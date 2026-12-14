import { isCommunityOperator } from './permissions';

describe('isCommunityOperator', () => {
  it('is true for the owner role (administrator flag)', () => {
    // 소유자 역할은 서버에서 모든 권한 비트(Flags::ALL)로 내려온다.
    expect(isCommunityOperator(0x1fffff)).toBe(true);
    expect(isCommunityOperator(0x1)).toBe(true);
  });

  it('is false for admins without the administrator flag', () => {
    // 관리자·중재자 역할은 administrator 비트가 없다.
    expect(isCommunityOperator(0x1ffffe)).toBe(false);
    expect(isCommunityOperator(0x400)).toBe(false);
  });

  it('is false for regular and signed-out users', () => {
    expect(isCommunityOperator(0)).toBe(false);
  });
});
