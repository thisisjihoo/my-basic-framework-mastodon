import { applyTextEffect } from '../text_effects';

describe('applyTextEffect', () => {
  it('wraps the selection with the marker and keeps it selected', () => {
    const r = applyTextEffect('안녕 친구', 3, 5, 'bold', '굵은 글');
    expect(r.text).toBe('안녕 **친구**');
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe('친구');
  });

  it('inserts the placeholder when nothing is selected', () => {
    const r = applyTextEffect('가나', 2, 2, 'italic', '기울인 글');
    expect(r.text).toBe('가나*기울인 글*');
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe('기울인 글');
  });

  it('uses three tildes for strikethrough and two underscores for underline', () => {
    expect(applyTextEffect('a', 0, 1, 'strike', '').text).toBe('~~~a~~~');
    expect(applyTextEffect('a', 0, 1, 'underline', '').text).toBe('__a__');
    expect(applyTextEffect('a', 0, 1, 'code', '').text).toBe('`a`');
  });

  it('accepts a reversed selection', () => {
    expect(applyTextEffect('abc', 2, 0, 'bold', '').text).toBe('**ab**c');
  });

  it('quotes every selected line from the start of the first line', () => {
    const r = applyTextEffect('첫줄\n둘째\n셋째', 4, 8, 'quote', '인용');
    expect(r.text).toBe('첫줄\n> 둘째\n> 셋째');
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe('둘째\n> 셋째');
  });

  it('quotes a placeholder on an empty line', () => {
    const r = applyTextEffect('위\n', 2, 2, 'quote', '인용할 글');
    expect(r.text).toBe('위\n> 인용할 글');
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe('인용할 글');
  });

  it('keeps surrounding spaces outside the markers', () => {
    const r = applyTextEffect('a word b', 1, 7, 'bold', '굵은 글');
    expect(r.text).toBe('a **word** b');
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe('word');
  });

  it('wraps each line separately and skips empty lines', () => {
    expect(applyTextEffect('a\n\nb', 0, 4, 'strike', '').text).toBe(
      '~~~a~~~\n\n~~~b~~~',
    );
  });

  it('does not pull the next line into a quote after a line selection', () => {
    expect(applyTextEffect('a\nb', 0, 2, 'quote', '인용').text).toBe('> a\nb');
  });

  it('quotes the whole current line when nothing is selected', () => {
    expect(applyTextEffect('hello\nx', 0, 0, 'quote', '인용').text).toBe(
      '> hello\nx',
    );
  });

  it('inserts the placeholder for a selection of only spaces', () => {
    expect(applyTextEffect('a   b', 1, 4, 'bold', '굵은 글').text).toBe(
      'a   **굵은 글**b',
    );
  });
});
