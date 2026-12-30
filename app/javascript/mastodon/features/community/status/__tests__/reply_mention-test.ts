import { fromJS } from 'immutable';

import {
  removeEdgeMentions,
  replyRecipients,
  withoutRecipients,
} from '../reply_mention';

const url = (name: string) => `http://localhost:3000/@${name}`;
const mention = (name: string) =>
  `<span class="h-card" translate="no"><a href="${url(name)}" class="u-url mention">@<span>${name}</span></a></span>`;

const admin = mention('admin');
const other = mention('chara_b');
const urls = [url('admin'), url('chara_b')];

describe('removeEdgeMentions', () => {
  it.each([
    [`<p>${admin} 안녕</p>`, '<p>안녕</p>'],
    [`<p>${admin}<br>안녕</p>`, '<p>안녕</p>'],
    [`<p>${admin}</p><p>안녕</p>`, '<p>안녕</p>'],
    [`<p>${admin} ${other} 안녕</p>`, '<p>안녕</p>'],
    [`<p>안녕 ${other} ${admin}</p>`, '<p>안녕</p>'],
    [`<p>안녕</p><p>${admin}</p>`, '<p>안녕</p>'],
    [`<p>${admin} 안녕 ${other}</p>`, '<p>안녕</p>'],
    [`<p>${admin} <strong>굵게</strong></p>`, '<p><strong>굵게</strong></p>'],
    [
      `<p>${admin} ${mention('stranger')} 안녕</p>`,
      `<p>${mention('stranger')} 안녕</p>`,
    ],
    // 본문 전체를 색·굵게로 감싼 답글(#77 리뷰)
    [
      `<p><span class="fx-color" data-fx-color="#f00">${admin} 안녕</span></p>`,
      '<p><span class="fx-color" data-fx-color="#f00">안녕</span></p>',
    ],
    [`<p><strong>안녕 ${admin}</strong></p>`, '<p><strong>안녕</strong></p>'],
    [
      `<p><span class="fx-bg" data-fx-bg="#ff0">${admin}</span> 안녕</p>`,
      '<p>안녕</p>',
    ],
  ])('%s', (html, expected) => {
    expect(removeEdgeMentions(html, urls)).toBe(expected);
  });

  it.each([
    `<p>어제 ${admin} 이랑 만났어</p>`,
    `<p>${admin}님 안녕</p>`,
    `<p>${mention('stranger')} 안녕</p>`,
    `<blockquote>${admin} 안녕</blockquote>`,
  ])('그대로 둔다: %s', (html) => {
    expect(removeEdgeMentions(html, urls)).toBe(html);
  });

  it('멘션만 있으면 null', () => {
    expect(removeEdgeMentions(`<p>${admin} ${other}</p>`, urls)).toBeNull();
  });
});

describe('replyRecipients', () => {
  const mentions = [
    { id: '3', acct: 'chara_b' },
    { id: '1', acct: 'admin' },
    { id: '2', acct: 'writer' },
  ];
  const accts = (...args: Parameters<typeof replyRecipients>) =>
    replyRecipients(...args).map(({ acct }) => acct);

  it('받는 사람을 먼저, 언급한 사람을 모두 넣고 글쓴이는 뺀다', () => {
    expect(accts('2', { id: '1' }, mentions)).toEqual(['admin', 'chara_b']);
  });

  it('본문에 안 쓴 받는 사람도 넣는다', () => {
    expect(accts('2', { id: '9', acct: 'moon' }, [])).toEqual(['moon']);
  });

  it('내 글에 이어 쓰면 언급한 사람만 넣는다', () => {
    expect(accts('2', { id: '2', acct: 'writer' }, mentions)).toEqual([
      'chara_b',
      'admin',
    ]);
  });
});

describe('withoutRecipients', () => {
  const html = `<p>${admin} 안녕</p>`;
  const reply = {
    account: { id: '2' },
    in_reply_to_id: '9',
    in_reply_to_account_id: '1',
    mentions: [{ id: '1', acct: 'admin', url: url('admin') }],
    media_attachments: [],
  };
  const show = (changes: object, content = html) =>
    withoutRecipients(content, fromJS({ ...reply, ...changes }));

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
