import type { List as ImmutableList, Map as ImmutableMap } from 'immutable';

import { compareUrls } from 'mastodon/utils/compare_urls';

const isSpace = (node: ChildNode | null) =>
  node?.nodeType === Node.TEXT_NODE && !node.textContent?.trim();

// 본문 맨 앞에 이어진 멘션 중에서 targetUrl을 가리키는 것을 뺀다. 나머지 멘션은 그대로 둔다.
// 바로 뒤에 글자가 붙어 있으면("@admin님") 문장의 일부이므로 빼지 않는다.
// 빼고 나서 아무것도 안 남으면 null.
export const removeLeadingMention = (html: string, targetUrl: string) => {
  const template = document.createElement('template');
  template.innerHTML = html.trim();

  const paragraph = template.content.firstElementChild;
  if (paragraph?.localName !== 'p') return html;

  let node = paragraph.firstChild;
  let removed = false;

  while (node) {
    const next: ChildNode | null = node.nextSibling;

    if (node instanceof HTMLElement && node.classList.contains('h-card')) {
      const link = node.querySelector<HTMLAnchorElement>('a.mention');
      const endsHere =
        !next ||
        (next instanceof HTMLElement && next.localName === 'br') ||
        /^\s/.test(next.textContent ?? '');

      if (link && endsHere && compareUrls(link.href, targetUrl)) {
        node.remove();
        removed = true;
      }
    } else if (!isSpace(node)) {
      break;
    }

    node = next;
  }

  if (!removed) return html;

  // 멘션이 있던 자리 뒤의 빈칸과 줄바꿈도 지운다.
  while (
    paragraph.firstChild &&
    (isSpace(paragraph.firstChild) ||
      (paragraph.firstChild as Element).localName === 'br')
  ) {
    paragraph.firstChild.remove();
  }
  if (paragraph.firstChild?.nodeType === Node.TEXT_NODE) {
    paragraph.firstChild.textContent =
      paragraph.firstChild.textContent?.trimStart() ?? '';
  }
  if (!paragraph.hasChildNodes()) {
    paragraph.remove();
  }

  return template.content.textContent.trim() ? template.innerHTML : null;
};

export type ReplyStatus = ImmutableMap<string, unknown>;

// 답글 위에 "@아이디 님에게 보내는 답글"(ReplyToLine)이 보이면 본문 앞의 같은 @아이디는 숨긴다.
// 화면에서만 빼는 것이라 글 자체와 알림은 그대로다. 그룹 글에는 그 줄이 없으므로 숨기지 않는다.
export const withoutReplyTarget = (html: string, status: ReplyStatus) => {
  const targetId = status.get('in_reply_to_account_id') as string | null;

  if (
    !status.get('in_reply_to_id') ||
    !targetId ||
    targetId === status.getIn(['account', 'id']) ||
    status.get('community_group')
  ) {
    return html;
  }

  const mentions = status.get('mentions') as ImmutableList<
    ImmutableMap<string, string>
  >;
  const url = mentions
    .find((mention) => mention.get('id') === targetId)
    ?.get('url');
  if (!url) return html;

  const content = removeLeadingMention(html, url);
  if (content !== null) return content;

  // 멘션만 있는 글은 사진이나 투표가 있을 때만 비운다(아무것도 없는 글로 보이지 않게).
  const hasMore =
    (status.get('media_attachments') as ImmutableList<unknown>).size > 0 ||
    !!status.get('poll') ||
    !!status.get('quote');
  return hasMore ? '' : html;
};
