import { toServerSideType } from './filters';

describe('toServerSideType', () => {
  it('maps the community public tab and pending mentions to the home context', () => {
    // 커뮤 서버: 퍼블릭 탭과 답장할 멘션은 홈 피드에서 고른 글이다.
    expect(toServerSideType('home_public')).toBe('home');
    expect(toServerSideType('pending_mentions')).toBe('home');
  });

  it('keeps the official mapping', () => {
    expect(toServerSideType('home')).toBe('home');
    expect(toServerSideType('community')).toBe('public');
    expect(toServerSideType('detailed')).toBe('thread');
  });
});
