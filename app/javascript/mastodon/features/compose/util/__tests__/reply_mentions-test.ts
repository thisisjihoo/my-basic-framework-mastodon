import { withoutReplyMentions } from '../counter';

describe('withoutReplyMentions', () => {
  it('removes the leading reply mentions', () => {
    expect(withoutReplyMentions('@chara_c @chara_d 안녕')).toBe('안녕');
  });

  it('keeps the text when it is only mentions', () => {
    expect(withoutReplyMentions('@chara_c ')).toBe('');
  });

  it('keeps mentions in the middle of the text', () => {
    expect(withoutReplyMentions('안녕 @chara_c 반가워')).toBe(
      '안녕 @chara_c 반가워',
    );
  });

  it('removes the same username only once', () => {
    expect(withoutReplyMentions('@chara_c @CHARA_C 안녕')).toBe(
      '@CHARA_C 안녕',
    );
  });

  it('does not remove a mention glued to the next word', () => {
    expect(withoutReplyMentions('@chara_c님 안녕')).toBe('@chara_c님 안녕');
  });
});
