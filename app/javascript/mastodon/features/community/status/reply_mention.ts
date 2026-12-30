import type { List as ImmutableList, Map as ImmutableMap } from 'immutable';

import { compareUrls } from 'mastodon/utils/compare_urls';

const isBlank = (node: ChildNode | null) =>
  (node?.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) ||
  (node instanceof HTMLElement && node.localName === 'br');

const isMention = (node: ChildNode | null): node is HTMLElement =>
  node instanceof HTMLElement && node.classList.contains('h-card');

// 문단 끝을 통째로 감싼 텍스트 효과(색·굵게 등). 그 안까지 들어가서 끝의 멘션을 찾는다.
const isEffectWrapper = (node: ChildNode | null): node is HTMLElement =>
  node instanceof HTMLElement &&
  (['strong', 'em', 'u', 'del'].includes(node.localName) ||
    (node.localName === 'span' &&
      (node.classList.contains('fx-color') ||
        node.classList.contains('fx-bg'))));

// 멘션 옆에 글자가 붙어 있으면("@admin님") 문장의 일부다.
const isApart = (neighbor: ChildNode | null, side: RegExp) =>
  !neighbor ||
  isBlank(neighbor) ||
  isMention(neighbor) ||
  (neighbor.nodeType === Node.TEXT_NODE &&
    side.test(neighbor.textContent ?? ''));

// 문단의 한쪽 끝에 이어진 멘션 가운데 urls에 있는 것을 빼고, 그 자리의 빈칸도 지운다.
const trimMentions = (
  paragraph: Element,
  urls: string[],
  edge: 'start' | 'end',
) => {
  const fromStart = edge === 'start';
  const first = () => (fromStart ? paragraph.firstChild : paragraph.lastChild);

  const wrapper = first();
  if (isEffectWrapper(wrapper)) {
    if (!trimMentions(wrapper, urls, edge)) return false;
    cleanEdge(paragraph, first, fromStart);
    return true;
  }

  let node = first();
  let removed = false;

  while (node && (isMention(node) || isBlank(node))) {
    const inner: ChildNode | null = fromStart
      ? node.nextSibling
      : node.previousSibling;
    const href = isMention(node)
      ? node.querySelector<HTMLAnchorElement>('a.mention')?.href
      : undefined;

    if (
      href &&
      isApart(inner, fromStart ? /^\s/ : /\s$/) &&
      urls.some((url) => compareUrls(href, url))
    ) {
      node.remove();
      removed = true;
    }
    node = inner;
  }

  if (!removed) return false;

  cleanEdge(paragraph, first, fromStart);
  return true;
};

// 멘션을 뺀 자리의 빈칸을 지우고, 비었으면 그 요소도 지운다.
function cleanEdge(
  paragraph: Element,
  first: () => ChildNode | null,
  fromStart: boolean,
) {
  while (isBlank(first())) {
    first()?.remove();
  }
  const text = first();
  if (text?.nodeType === Node.TEXT_NODE) {
    text.textContent = fromStart
      ? (text.textContent ?? '').trimStart()
      : (text.textContent ?? '').trimEnd();
  }
  if (!paragraph.hasChildNodes()) {
    paragraph.remove();
  }
}

// 본문 맨 앞과 맨 뒤에 있는 urls의 멘션을 뺀다. 문장 중간의 멘션은 빼면 말이 안 되므로 둔다.
// 빼고 나서 아무것도 안 남으면 null.
export const removeEdgeMentions = (html: string, urls: string[]) => {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  const { content } = template;

  const start = content.firstElementChild;
  const startRemoved =
    start?.localName === 'p' && trimMentions(start, urls, 'start');
  const end = content.lastElementChild;
  const endRemoved = end?.localName === 'p' && trimMentions(end, urls, 'end');

  if (!startRemoved && !endRemoved) return html;
  return content.textContent.trim() ? template.innerHTML : null;
};

interface Person {
  id: string;
  acct: string;
  url?: string;
}

// 답글 위에 이름을 보여 줄 사람: 답글 받는 사람과 글에서 언급한 사람 전부. 글쓴이 자신은 뺀다.
// 아직 불러오지 않은 계정은 글의 멘션 목록에서 아이디를 찾는다.
export const replyRecipients = (
  authorId: string,
  target: { id?: string | null; acct?: string },
  mentions: Person[],
): Person[] => {
  const mentioned = mentions.find(({ id }) => id === target.id);
  const acct = target.acct ?? mentioned?.acct;
  const people =
    target.id && acct ? [{ id: target.id, acct, url: mentioned?.url }] : [];

  return [...people, ...mentions.filter(({ id }) => id !== target.id)].filter(
    ({ id }) => id !== authorId,
  );
};

// 답글 위의 줄(ReplyToLine)에 나온 사람의 @아이디를 본문에서 숨긴다.
// 화면에서만 빼는 것이라 글 자체와 알림은 그대로다. 그룹 글에는 그 줄이 없으므로 숨기지 않는다.
export const withoutRecipients = (
  html: string,
  status: ImmutableMap<string, unknown>,
) => {
  if (!status.get('in_reply_to_id') || status.get('community_group')) {
    return html;
  }

  const mentions = (
    status.get('mentions') as ImmutableList<ImmutableMap<string, string>>
  ).toJS() as unknown as Person[];
  const urls = replyRecipients(
    status.getIn(['account', 'id']) as string,
    { id: status.get('in_reply_to_account_id') as string | null },
    mentions,
  ).flatMap(({ url }) => url ?? []);
  if (urls.length === 0) return html;

  const content = removeEdgeMentions(html, urls);
  if (content !== null) return content;

  // 멘션만 있는 글은 사진이나 투표가 있을 때만 비운다(아무것도 없는 글로 보이지 않게).
  const hasMore =
    (status.get('media_attachments') as ImmutableList<unknown>).size > 0 ||
    !!status.get('poll') ||
    !!status.get('quote');
  return hasMore ? '' : html;
};
