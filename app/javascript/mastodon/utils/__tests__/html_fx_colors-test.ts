import type React from 'react';

import { htmlStringToComponents, isLightColor } from '../html';

type Element = React.ReactElement<{
  style?: Record<string, string>;
  children?: React.ReactNode[];
}>;

const firstSpan = (input: string) => {
  const [p] = htmlStringToComponents(input) as Element[];
  return (p?.props.children ?? [])[0] as Element;
};

describe('htmlStringToComponents 글자 색 효과', () => {
  it('turns data-fx-color and data-fx-bg into a style', () => {
    const span = firstSpan(
      '<p><span class="fx-color" data-fx-color="#e74c3c" data-fx-bg="#fff">a</span></p>',
    );

    expect(span.props.style).toEqual({
      color: '#e74c3c',
      backgroundColor: '#fff',
    });
  });

  it('picks a readable text color when only a background is set', () => {
    expect(
      firstSpan('<p><span data-fx-bg="#ffff00">a</span></p>').props.style,
    ).toEqual({ backgroundColor: '#ffff00', color: '#1a1a1a' });
    expect(
      firstSpan('<p><span data-fx-bg="#123">a</span></p>').props.style,
    ).toEqual({ backgroundColor: '#123', color: '#ffffff' });
  });

  it('tells light and dark colors apart', () => {
    expect(isLightColor('#fff')).toBe(true);
    expect(isLightColor('#fff3a0')).toBe(true);
    expect(isLightColor('#000')).toBe(false);
    expect(isLightColor('#4a2b8c')).toBe(false);
  });

  it('keeps text that is nested deeply (quote, effects, 3 colors, mention)', () => {
    const input =
      '<blockquote><p><strong><em><u><del><span data-fx-color="#f00"><span data-fx-bg="#fff"><span data-fx-color="#00f"><span class="h-card"><a href="x"><span>깊은글</span></a></span></span></span></span></del></u></em></strong></p></blockquote>';
    const output = htmlStringToComponents(input);

    expect(JSON.stringify(output, (_k, v: unknown) => v)).toContain('깊은글');
  });

  it('ignores values that are not hex colors', () => {
    const span = firstSpan(
      '<p><span data-fx-color="red;background:url(x)">a</span></p>',
    );

    expect(span.props.style).toBeUndefined();
  });

  it('ignores the attributes on other tags', () => {
    const [p] = htmlStringToComponents(
      '<p data-fx-color="#f00">a</p>',
    ) as Element[];

    expect(p?.props.style).toBeUndefined();
  });
});
