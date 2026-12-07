import type { RunReport } from "./report.ts";
import type { SummaryRow } from "./summary.ts";
import type { Lang } from "./ai.ts";
const TEXT = {
  en: { question: "How complete are this network's rules?", documented: "Documented checks", partial: "Partial checks", basic: "Basic checks only", unknown: "No network selected", revision: "Rules version", reviewed: "Last verified", unverified: "Not verified", source: "Source", none: "No source recorded", note: "Confirm current requirements before release; this is not network certification." },
  ru: { question: "Насколько полны правила этой сети?", documented: "Проверки со ссылками на документацию", partial: "Частичная проверка", basic: "Только базовые проверки", unknown: "Сеть не выбрана", revision: "Версия правил", reviewed: "Последняя сверка", unverified: "Не подтверждена", source: "Источник", none: "Источник не указан", note: "Перед выпуском сверьте актуальные требования: это не сертификация рекламной сети." },
  fr: { question: "Les règles de ce réseau sont-elles complètes ?", documented: "Vérifications documentées", partial: "Vérifications partielles", basic: "Vérifications de base", unknown: "Aucun réseau choisi", revision: "Version des règles", reviewed: "Dernière vérification", unverified: "Non vérifiée", source: "Source", none: "Aucune source enregistrée", note: "Confirmez les exigences actuelles avant la sortie ; ceci ne certifie pas l'acceptation par le réseau." },
};
export const networkSummary = (report: RunReport, lang: Lang): SummaryRow => {
  const t = TEXT[lang];
  const rules = report.network?.rules;
  return { id: "network-coverage", question: t.question,
    answer: rules?.support === "documented" && rules.lastVerifiedAt ? "yes" : "unknown",
    text: `${report.network ? rules ? t[rules.support] : t.partial : t.unknown}. ${t.note}`,
    items: [ `${t.revision}: ${rules?.revision || "—"}`, `${t.reviewed}: ${rules?.lastVerifiedAt || t.unverified}`,
      ...(rules?.sources.length ? rules.sources.map((url) => `${t.source}: ${url}`) : [t.none]) ],
  };
};
