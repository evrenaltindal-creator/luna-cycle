import { beforeEach, describe, expect, it, vi } from "vitest";
import { LocalNotifications, Weekday } from "@capacitor/local-notifications";
import { LUNA_REMINDER_ID, syncWeeklyCheckIn } from "./notification.service";

vi.mock("@/platform/platform", () => ({ isNativePlatform: () => true }));
vi.mock("@/i18n", () => ({ t: (source: string) => source }));
vi.mock("@capacitor/local-notifications", async importOriginal => ({
  ...await importOriginal<typeof import("@capacitor/local-notifications")>(),
  LocalNotifications: {
    checkPermissions: vi.fn(),
    schedule: vi.fn(),
    cancel: vi.fn(),
  },
}));

describe("weekly check-in reminder", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: "granted" });
    vi.mocked(LocalNotifications.schedule).mockImplementation(async ({ notifications }) => ({
      notifications: notifications.map(({ id }) => ({ id })),
    }));
  });

  it("schedules a recurring Sunday reminder with neutral text and its own ID", async () => {
    expect(await syncWeeklyCheckIn(true)).toBe(true);
    const reminder = vi.mocked(LocalNotifications.schedule).mock.calls[0][0].notifications[0];
    expect(reminder.id).not.toBe(LUNA_REMINDER_ID);
    expect(reminder).toMatchObject({
      title: "Luna Cycle",
      body: "Bugün kendini nasıl hissediyorsun?",
      schedule: { on: { weekday: Weekday.Sunday, hour: 18, minute: 0, second: 0 } },
    });

    expect(await syncWeeklyCheckIn(false)).toBe(true);
    expect(LocalNotifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: reminder.id }] });
  });

  it("does not schedule without device permission", async () => {
    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: "denied" });
    expect(await syncWeeklyCheckIn(true)).toBe(false);
    expect(LocalNotifications.schedule).not.toHaveBeenCalled();
  });

  it("does not report success if the plugin returns no scheduled ID", async () => {
    vi.mocked(LocalNotifications.schedule).mockResolvedValue({ notifications: [] });
    expect(await syncWeeklyCheckIn(true)).toBe(false);
  });
});
