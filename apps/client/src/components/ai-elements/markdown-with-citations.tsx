import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import {
  InlineCitation,
  InlineCitationCard,
  InlineCitationText,
} from "@/components/ai-elements/inline-citation";

const CITE_REGEX = /<cite\s+([^>]+)>([\s\S]*?)<\/cite>/gi;

function parseCiteAttributes(attrString: string): {
  url?: string;
  title?: string;
  index?: string;
} {
  const urlMatch = attrString.match(/url=["']([^"']+)["']/i);
  const titleMatch = attrString.match(/title=["']([^"']+)["']/i);
  const indexMatch = attrString.match(/index=["']([^"']+)["']/i);
  return {
    url: urlMatch?.[1],
    title: titleMatch?.[1],
    index: indexMatch?.[1],
  };
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

interface MarkdownWithCitationsProps {
  content: string;
}

/**
 * Renders markdown text while converting `<cite url="..." title="...">...</cite>`
 * (and legacy `<cite index="...">`) tags into interactive `InlineCitation` hover badges.
 */
export function MarkdownWithCitations({ content }: MarkdownWithCitationsProps) {
  if (!content) return null;

  if (!/<cite\s+/i.test(content)) {
    return <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>;
  }

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  // Normalize spacing around <cite> tags so adjacent words never stick together
  const normalized = content
    .replace(/([^\s(>])(<cite\s+)/gi, "$1 $2")
    .replace(/(<cite\s+[^>]+>)\s*/gi, "$1")
    .replace(/(<\/cite>)([^\s.,;:!?)\]])/gi, "$1 $2");

  CITE_REGEX.lastIndex = 0;
  while ((match = CITE_REGEX.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      const before = normalized.slice(lastIndex, match.index);
      const hasTrailingSpace = /\s$/.test(before);
      parts.push(
        <ReactMarkdown
          key={`md-${keyCounter++}`}
          remarkPlugins={[remarkGfm]}
          components={{
            p: ({ children }) => <span>{children}</span>,
          }}
        >
          {before}
        </ReactMarkdown>
      );
      if (hasTrailingSpace) {
        parts.push(" ");
      }
    }

    const { url, title, index } = parseCiteAttributes(match[1]);
    const citeText = match[2];
    const badgeLabel = url ? getHostname(url) : index ? `[${index}]` : "source";

    parts.push(
      <InlineCitation key={`cite-${keyCounter++}`}>
        <InlineCitationText>{citeText}</InlineCitationText>
        <InlineCitationCard>
          <HoverCardTrigger asChild>
            <Badge
              variant="secondary"
              className="ml-1 cursor-pointer rounded-full px-1.5 py-0 text-[10px] font-medium align-baseline"
            >
              {badgeLabel}
            </Badge>
          </HoverCardTrigger>
          <HoverCardContent className="w-80 p-3 text-xs space-y-1.5">
            {url ? (
              <>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-foreground hover:underline flex items-center gap-1"
                >
                  <span className="truncate">{title || badgeLabel}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
                </a>
                <p className="text-[11px] text-muted-foreground truncate">{url}</p>
              </>
            ) : (
              <div className="font-medium text-foreground">
                Source Citation {index ? `(${index})` : ""}
              </div>
            )}
            <p className="text-muted-foreground leading-relaxed line-clamp-3">
              {citeText}
            </p>
          </HoverCardContent>
        </InlineCitationCard>
      </InlineCitation>
    );

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < normalized.length) {
    parts.push(
      <ReactMarkdown
        key={`md-${keyCounter++}`}
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <span>{children}</span>,
        }}
      >
        {normalized.slice(lastIndex)}
      </ReactMarkdown>
    );
  }

  return <div className="space-y-2">{parts}</div>;
}
