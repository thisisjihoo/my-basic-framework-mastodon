import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { FormattedMessage } from 'react-intl';

import classNames from 'classnames';

// 원글(답글 대상, 수정 전 글)을 4줄까지만 보여 주고, 넘치면 "더 보기"를 붙인다.
// 4줄 높이는 CSS(.community-collapsible--clamped)에서 정한다.
// 다른 글로 바뀌면 부모가 key를 바꿔 새로 접힌 상태로 시작한다.
export const Collapsible: React.FC<{
  className?: string;
  children: React.ReactNode;
}> = ({ className, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    setOverflowing(el.scrollHeight > el.clientHeight + 1);
  }, [children, expanded]);

  const handleToggle = useCallback(() => {
    setExpanded((value) => !value);
  }, []);

  return (
    <>
      <div
        ref={ref}
        className={classNames(className, 'community-collapsible', {
          'community-collapsible--clamped': !expanded,
        })}
      >
        {children}
      </div>
      {(overflowing || expanded) && (
        <button
          type='button'
          className='community-collapsible__toggle'
          aria-expanded={expanded}
          onClick={handleToggle}
        >
          {expanded ? (
            <FormattedMessage
              id='community.compose.show_less'
              defaultMessage='Show less'
            />
          ) : (
            <FormattedMessage
              id='community.compose.show_more'
              defaultMessage='Show more'
            />
          )}
        </button>
      )}
    </>
  );
};
