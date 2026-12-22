import { urlRegex } from './url_regex';

const urlPlaceholder = '$2xxxxxxxxxxxxxxxxxxxxxxx';

export function countableText(inputText) {
  return inputText
    .replace(urlRegex, urlPlaceholder)
    .replace(/(^|[^/\w])@(([a-z0-9_]+)@[a-z0-9.-]+[a-z0-9]+)/ig, '$1@$3');
}

// 커뮤 서버: 답글 맨 앞의 받는 사람 @아이디(답글 상자가 미리 넣어 주는 것)는 글자 수에 넣지 않는다.
// 서버(StatusLengthValidator)와 같은 기준: 받는 사람(원글 쓴 사람과 원글에 보이는 멘션)만, 한 사람당 한 번만 뺀다.
const leadingReplyMentionRegex = /^@([a-z0-9_]+)(?:[ \t\r\n\f\v]+|$)/i;

/**
 * @param {string} inputText
 * @param {string[]} recipients 받는 사람 아이디(소문자)
 * @returns {string}
 */
export function withoutReplyMentions(inputText, recipients) {
  const allowed = new Set(recipients);
  const seen = new Set();
  let rest = inputText;

  for (;;) {
    const match = leadingReplyMentionRegex.exec(rest);
    if (!match) break;

    const username = match[1].toLowerCase();
    if (!allowed.has(username) || seen.has(username)) break;

    seen.add(username);
    rest = rest.slice(match[0].length);
  }

  return rest;
}
