/** Renders bold text and bullet lines from assistant answers without injecting HTML. */
export function RichText({ text }: { text: string }) {
  return <>{text.split("\n").map((line, n) => {
    const bullet = /^\s*[-*] /.test(line);
    const parts = line.replace(/^\s*[-*] |^#+ /, "").split(/\*\*(.+?)\*\*/g);
    return <span key={n} className={`block min-h-2 ${bullet ? "list-item ml-4 list-disc" : ""}`}>{parts.map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : part)}</span>;
  })}</>;
}
