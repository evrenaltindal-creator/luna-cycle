import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getLanguage, t } from "@/i18n";
import "./period-guide.css";

const assetDirectory = "/period-guide";
const title = "Bedeninle barışık yaşa";
const sources = {
  cycle: ["NHS — Adet döngüsü", "https://www.nhs.uk/conditions/periods/fertility-in-the-menstrual-cycle/"],
  first: ["ACOG — İlk adet", "https://www.acog.org/womens-health/faqs/your-first-period"],
  adolescence: ["ACOG — Ergenlikte adet döngüsü", "https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2015/12/menstruation-in-girls-and-adolescents-using-the-menstrual-cycle-as-a-vital-sign"],
  pain: ["NHS — Adet ağrısı", "https://www.nhs.uk/symptoms/period-pain/"],
  pms: ["NHS — Adet öncesi sendromu", "https://www.nhs.uk/conditions/pre-menstrual-syndrome/"],
  menopause: ["DSÖ — Menopoz", "https://www.who.int/news-room/fact-sheets/detail/menopause"],
  bleeding: ["ACOG — Olağandışı rahim kanaması", "https://www.acog.org/womens-health/faqs/abnormal-uterine-bleeding"],
  heavy: ["NHS — Yoğun adet kanaması", "https://www.nhs.uk/conditions/heavy-periods/"],
  unexpected: ["NHS — Adet arası veya cinsel ilişki sonrası kanama", "https://www.nhs.uk/symptoms/vaginal-bleeding-between-periods-or-after-sex/"],
} as const;

type Chapter = {
  id: string;
  title: string;
  image?: string;
  sections: Array<{ heading?: string; text: string }>;
  sources: Array<keyof typeof sources>;
};

const chapters: Chapter[] = [
  {
    id: "what-is-a-period",
    title: "Adet nedir, neden olur?",
    image: "02-biyolojik-uyum.jpg",
    sections: [
      { text: "Adet görmek bir hastalık değildir. Döngü boyunca hormonların etkisiyle rahmin iç tabakası kalınlaşır. Gebelik oluşmadığında hormon düzeyleri düşer ve bu tabakanın bir kısmı kanla birlikte vücuttan atılır." },
      { text: "Döngü, bir adetin ilk gününden bir sonraki adetin ilk gününe kadar ölçülür. Başlangıç tarihlerini, kanama süresini ve belirtileri not etmek zaman içindeki değişimleri fark etmeye yardımcı olabilir. ACOG, ergenlikte adet düzenini sağlık değerlendirmesinde dikkate alınan bir bulgu olarak ele alır." },
    ],
    sources: ["cycle", "adolescence"],
  },
  {
    id: "first-period",
    title: "İlk adet ve ilk yıllar",
    sections: [
      { text: "İlk adet çoğunlukla 12–13 yaş civarında başlar, ancak başlangıç yaşı kişiden kişiye değişir. İlk yıllarda döngüler yetişkinliktekinden daha değişken olabilir. Ergenlikte döngülerin çoğu 21–45 gün arasındadır." },
      { text: "Kanama çoğunlukla 2–7 gün sürer. Kanamanın yoğunluğu ve hissedilen belirtiler kişiden kişiye ve aydan aya değişebilir. 15 yaşına kadar ilk adet başlamadıysa veya adetler arasında 90 gün geçtiyse bir sağlık uzmanıyla görüşmek gerekir." },
    ],
    sources: ["adolescence", "first", "cycle"],
  },
  {
    id: "four-phases",
    title: "Döngünün dört evresi",
    image: "03-dort-evre.jpg",
    sections: [
      { heading: "Adet", text: "Kanamanın ilk günü döngünün ilk günüdür. Rahim iç tabakasının bir kısmı atılır. Rahim kasılmaları karın bölgesinde krampa, bazen bel ve uyluklara yayılan ağrıya yol açabilir." },
      { heading: "Foliküler evre", text: "Kanamanın başladığı gün bu evre de başlar. Yumurtalıkta foliküller gelişir. Östrojen yükseldikçe rahim iç tabakası yeniden kalınlaşır." },
      { heading: "Yumurtlama", text: "Yumurtalıktan bir yumurta salınabilir. Bunun zamanı döngüden döngüye değişir. Luna Cycle yumurtlama veya doğurganlık günü hesaplamaz. Adet tahmini doğum kontrolü amacıyla kullanılamaz." },
      { heading: "Luteal evre", text: "Yumurtlama gerçekleşirse progesteron artar. Gebelik oluşmadığında hormon düzeyleri düşer ve yeni adet başlayabilir." },
    ],
    sources: ["cycle", "pain"],
  },
  {
    id: "symptoms",
    title: "Belirtiler, ruh hâli ve PMS",
    image: "04-ruhsal-denge.jpg",
    sections: [
      { text: "Adet öncesinde şişkinlik, göğüs hassasiyeti, baş ağrısı, yorgunluk veya ruh hâlinde değişiklik görülebilir. Bu belirtiler herkeste olmaz ve aydan aya değişebilir. Döngüdeki hormon değişimleri rol oynayabilir." },
      { text: "Günlüğüne belirtinin ne zaman başladığını ve günlük yaşamını nasıl etkilediğini yazabilirsin. Bazı kişilerde ılık duş, havluya sarılmış bir sıcak su torbası veya hafif yürüyüş adet kramplarını hafifletebilir. Ağrı veya duygusal belirtiler günlük yaşamını etkiliyorsa bir sağlık uzmanıyla konuş." },
    ],
    sources: ["pms", "pain"],
  },
  {
    id: "life-stages",
    title: "Ergenlikten menopoza",
    image: "05-yas-donemleri.jpg",
    sections: [
      { heading: "Ergenlik ve yetişkinlik", text: "İlk adetlerden sonra düzenin oturması zaman alabilir. Yetişkinlikte de herkesin döngüsü aynı uzunlukta değildir. Gebelik ve emzirme gibi yaşam dönemlerinde adet düzeni değişebilir." },
      { heading: "Menopoza geçiş", text: "Menopoza yaklaşırken döngüler kısalabilir, uzayabilir veya atlanabilir. Sıcak basması, gece terlemesi ve uyku sorunları görülebilir. Deneyimler kişiden kişiye değişir." },
      { heading: "Menopoz", text: "Doğal menopoz çoğunlukla 45–55 yaş arasında gerçekleşir. Adet görmemenin başka bir nedeni yoksa, art arda 12 ay adet olmamak doğal menopozun göstergesidir. Menopozdan sonra görülen kanamanın değerlendirilmesi gerekir." },
    ],
    sources: ["adolescence", "cycle", "menopause", "bleeding"],
  },
  {
    id: "when-to-get-help",
    title: "Ne zaman bir uzmana danışmalı?",
    sections: [
      { heading: "Kanama veya ağrı günlük yaşamını etkiliyorsa", text: "Kanaman 7 günden uzun sürüyorsa, yoğunluk nedeniyle ped veya tamponu her 1–2 saatte bir değiştirmen gerekiyorsa ya da ağrı günlük işlerini engelliyorsa bir sağlık uzmanıyla görüş." },
      { heading: "Düzenin belirgin biçimde değiştiyse", text: "Adetlerin beklenmedik biçimde kesilirse veya belirgin şekilde düzensizleşirse değerlendirme iste. Adet arasında, cinsel ilişki sonrasında veya menopozdan sonra görülen kanamayı sağlık uzmanına bildir." },
      { heading: "Acil değerlendirme gerektirebilen durumlar", text: "Çok yoğun kanamayla birlikte baş dönmesi, bayılma, nefes darlığı veya göğüs ağrısı varsa hemen acil tıbbi yardım al. Adet gecikmesiyle birlikte olağandışı kanama ve karın ya da kasık ağrısı varsa acil değerlendirme iste." },
    ],
    sources: ["bleeding", "heavy", "pain", "unexpected"],
  },
];

export function PeriodGuideEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="period-guide-entry" onClick={onOpen}>
      <img src={`${assetDirectory}/01-kapak-luna-cycle.jpg`} alt="" width="64" height="64" />
      <span>
        <strong>{t("Adet döngüsü rehberi")}</strong>
        <small>{t("Adet, belirtiler ve yaşam dönemleri")}</small>
        {getLanguage() !== "tr" && <small>{t("Türkçe içerik")}</small>}
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  );
}

export function PeriodGuide({ onBack }: { onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <section className="page-view period-guide">
      <button type="button" className="text-link" onClick={onBack}>
        <ChevronLeft size={16} aria-hidden="true" />{t("Ana sayfa")}
      </button>
      <article lang="tr" aria-labelledby="period-guide-heading">
        <div className="period-guide-cover">
          <img src={`${assetDirectory}/01-kapak-luna-cycle.jpg`} alt="" />
          <div>
            <h1 id="period-guide-heading" tabIndex={-1} ref={heading}>{title}</h1>
            <p>Adet döngüsü rehberi</p>
          </div>
        </div>
        <p className="period-guide-note">Bu rehber genel sağlık bilgisi sunar. Kişisel tanı veya tedavi için bir sağlık uzmanına başvur.</p>
        {chapters.map(chapter => (
          <details key={chapter.id} className="period-guide-chapter">
            <summary><h2>{chapter.title}</h2></summary>
            <div className="period-guide-body">
              {chapter.image && <img src={`${assetDirectory}/${chapter.image}`} alt="" loading="lazy" />}
              {chapter.sections.map(({ heading: sectionHeading, text }) => (
                <section key={sectionHeading ?? text}>
                  {sectionHeading && <h3>{sectionHeading}</h3>}
                  <p>{text}</p>
                </section>
              ))}
              <div className="period-guide-sources">
                <h3>Kaynaklar</h3>
                <ul>{chapter.sources.map(id => {
                  const [label, url] = sources[id];
                  return <li key={id}><a href={url} target="_blank" rel="noopener noreferrer">{label}</a></li>;
                })}</ul>
              </div>
            </div>
          </details>
        ))}
      </article>
    </section>
  );
}
