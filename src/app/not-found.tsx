import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty">
      <h1>העמוד לא נמצא</h1>
      <p>
        ייתכן שהקישור שגוי או שהנושא עדיין לא פורסם. <Link href="/">חזרה לדאשבורד</Link>.
      </p>
    </div>
  );
}
