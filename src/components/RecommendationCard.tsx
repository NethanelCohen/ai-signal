import Link from "next/link";
import type { Recommendation } from "@/lib/queries";
import { TOPIC_TYPE_LABEL } from "@/lib/content-schema";
import { CopyButton } from "./CopyButton";
import { FreeTierBadge } from "./FreeTierBadge";
import { Icon } from "./Icon";

const CTA_ICON = { open: "external", setup: "gear", copy: "copy" } as const;

export function RecommendationCard({ rec, index }: { rec: Recommendation; index: number }) {
  const ctaIsCopy = rec.cta.kind === "copy" && rec.prompt;
  return (
    <article className="rec-card" style={{ animationDelay: `${index * 70}ms` }} aria-labelledby={`rec-${rec.slug}`}>
      <header className="rec-head">
        <span className="rec-rank" aria-label={rec.rank ? `המלצה מספר ${index + 1}` : "טרם דורג"}>
          {index + 1}
        </span>
        <div className="rec-title">
          <h2 id={`rec-${rec.slug}`}>
            <Link href={`/topics/${rec.slug}`}>
              <bdi>{rec.name}</bdi>
            </Link>
          </h2>
          <span className="chip">{TOPIC_TYPE_LABEL[rec.type]}</span>
        </div>
        {rec.score !== null ? (
          <span className="score-ring" style={{ "--score": rec.score } as React.CSSProperties} aria-label={`ציון התאמה ${rec.score} מתוך 100`}>
            <span>{Math.round(rec.score)}</span>
          </span>
        ) : (
          <span className="badge badge-muted">טרם דורג</span>
        )}
      </header>

      <p className="rec-why">{rec.why}</p>

      <dl className="rec-facts">
        <div>
          <dt>
            <Icon name="spark" size={16} /> מה תקבלו
          </dt>
          <dd>{rec.outcome}</dd>
        </div>
        <div>
          <dt>
            <Icon name="gear" size={16} /> מה צריך כדי להתחיל
          </dt>
          <dd>
            <ul>
              {rec.start_needs.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <span className="muted small">זמן עד התחלה: {rec.time_to_start}</span>
          </dd>
        </div>
        <div>
          <dt>
            <Icon name="check" size={16} /> שימוש חינמי
          </dt>
          <dd>
            <FreeTierBadge tier={rec.free_tier} />
            <span className="small"> {rec.free_tier.text}</span>
          </dd>
        </div>
      </dl>

      {rec.data_notice && (
        <p className="data-notice small">
          <Icon name="shield" size={16} /> <strong>מה נשלח:</strong> {rec.data_notice.sends}, אל <bdi>{rec.data_notice.service}</bdi>.
          {!rec.data_notice.verified && " מדיניות השימוש בנתונים טרם אומתה — בדקו לפני העלאת מידע רגיש."}
        </p>
      )}

      <div className="rec-actions">
        {ctaIsCopy ? (
          <>
            <CopyButton text={rec.prompt!} className="btn btn-glow" />
            <a href={rec.cta.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <Icon name="external" size={18} /> פתח את הכלי
            </a>
          </>
        ) : (
          <>
            <a href={rec.cta.url} target="_blank" rel="noopener noreferrer" className="btn btn-glow">
              <Icon name={CTA_ICON[rec.cta.kind]} size={18} /> {rec.cta.label}
            </a>
            {rec.prompt && <CopyButton text={rec.prompt} />}
          </>
        )}
        <Link href={`/topics/${rec.slug}#quickstart`} className="btn btn-ghost">
          <Icon name="play" size={18} /> מדריך התחלה ודוגמה
        </Link>
      </div>
      <p className="muted small rec-foot">
        דוגמה:{" "}
        <a href={rec.example.url} target="_blank" rel="noopener noreferrer">
          {rec.example.title}
        </a>{" "}
        ({rec.example.basis === "run" ? "אומתה בהרצה" : "מבוססת תיעוד"})
        {rec.evaluated_at && <> · הוערך {rec.evaluated_at}</>}
      </p>
    </article>
  );
}
