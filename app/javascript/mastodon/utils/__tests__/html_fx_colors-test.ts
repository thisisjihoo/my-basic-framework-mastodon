import type React from 'react';

import { htmlStringToComponents } from '../html';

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
