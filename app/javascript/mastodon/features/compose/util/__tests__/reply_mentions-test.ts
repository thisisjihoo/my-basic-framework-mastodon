import { withoutReplyMentions } from '../counter';

const recipients = ['chara_c', 'chara_d'];

describe('withoutReplyMentions', () => {
  it('removes the leading reply mentions', () => {
    expect(withoutReplyMentions('@chara_c @chara_d 안녕', recipients)).toBe(
      '안녕',
    );
  });

  it('returns empty when the text is only mentions', () => {
    expect(withoutReplyMentions('@chara_c ', recipients)).toBe('');
  });

  it('keeps mentions in the middle of the text', () => {
    expect(withoutReplyMentions('안녕 @chara_c 반가워', recipients)).toBe(
      '안녕 @chara_c 반가워',
    );
  });

  it('removes the same username only once', () => {
    expect(withoutReplyMentions('@chara_c @CHARA_C 안녕', recipients)).toBe(
      '@CHARA_C 안녕',
    );
  });

  it('does not remove a mention glued to the next word', () => {
    expect(withoutReplyMentions('@chara_c님 안녕', recipients)).toBe(
      '@chara_c님 안녕',
    );
  });

  it('stops at someone who is not a recipient', () => {
    expect(
      withoutReplyMentions('@chara_c @other @chara_d 안녕', recipients),
    ).toBe('@other @chara_d 안녕');
  });

  it('does not treat a full-width space as a separator', () => {
    expect(withoutReplyMentions('@chara_c\u3000안녕', recipients)).toBe(
      '@chara_c\u3000안녕',
    );
  });
});
