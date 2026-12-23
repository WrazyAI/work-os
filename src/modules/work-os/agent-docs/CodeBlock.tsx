import { highlightCode, type CodeLanguage } from "../code-highlight";
import CodePanel from "./CodePanel";

export default function CodeBlock({
  code,
  language,
  label,
  copyLabel,
  className,
}: {
  code: string;
  language: CodeLanguage;
  label: string;
  copyLabel?: string;
  className?: string;
}) {
  return (
    <CodePanel
      html={highlightCode(code, language)}
      text={code}
      label={label}
      copyLabel={copyLabel}
      className={className}
    />
  );
}
