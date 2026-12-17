import { fromJS } from 'immutable';

import { removeLeadingMention, withoutReplyTarget } from '../reply_mention';

const url = (name: string) => `http://localhost:3000/@${name}`;
const mention = (name: string) =>
  `<span class="h-card" translate="no"><a href="${url(name)}" class="u-url mention">@<span>${name}</span></a></span>`;

const admin = mention('admin');
const other = mention('chara_b');

describe('removeLeadingMention', () => {
  it.each([
    [`<p>${admin} 안녕</p>`, '<p>안녕</p>'],
    [`<p>${admin}<br>안녕</p>`, '<p>안녕</p>'],
    [`<p>${admin}</p><p>안녕</p>`, '<p>안녕</p>'],
    [`<p>${admin} ${other} 안녕</p>`, `<p>${other} 안녕</p>`],
    [`<p>${other} ${admin} 안녕</p>`, `<p>${other}  안녕</p>`],
    [`<p>${admin} <strong>굵게</strong></p>`, '<p><strong>굵게</strong></p>'],
    [`<p>${admin} ${admin} 안녕</p>`, '<p>안녕</p>'],
  ])('%s', (html, expected) => {
    expect(removeLeadingMention(html, url('admin'))).toBe(expected);
  });

  it.each([
    `<p>안녕 ${admin}</p>`,
    `<p>${admin}님 안녕</p>`,
    `<p>${other} 안녕</p>`,
    `<blockquote>${admin} 안녕</blockquote>`,
  ])('그대로 둔다: %s', (html) => {
    expect(removeLeadingMention(html, url('admin'))).toBe(html);
  });

  it('멘션만 있으면 null', () => {
    expect(removeLeadingMention(`<p>${admin}</p>`, url('admin'))).toBeNull();
  });
});

describe('withoutReplyTarget', () => {
  const html = `<p>${admin} 안녕</p>`;
  const reply = {
    account: { id: '2' },
    in_reply_to_id: '9',
    in_reply_to_account_id: '1',
    mentions: [{ id: '1', url: url('admin') }],
    media_attachments: [],
  };
  const show = (changes: object, content = html) =>
    withoutReplyTarget(content, fromJS({ ...reply, ...changes }));

  it('답글에서만 숨긴다', () => {
    expect(show({})).toBe('<p>안녕</p>');
    expect(show({ in_reply_to_id: null })).toBe(html);
  });

  it('받는 사람 줄이 없는 그룹 글에서는 그대로 둔다', () => {
    expect(show({ community_group: { id: '1', name: '그룹A' } })).toBe(html);
  });

  it('멘션만 있는 글은 사진이 있을 때만 비운다', () => {
    const only = `<p>${admin}</p>`;
    expect(show({}, only)).toBe(only);
    expect(show({ media_attachments: [{ id: '1' }] }, only)).toBe('');
  });
});
