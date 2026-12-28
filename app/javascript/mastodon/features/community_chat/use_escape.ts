import { useEffect, useRef } from 'react';

import { useAppSelector } from 'mastodon/store';

// 채팅에서 Esc로 뒤로 가기.
// - 한글 입력 중(조합 중)인 Esc와 창(모달)이 떠 있을 때의 Esc는 건드리지 않는다.
// - 새 채팅 패널처럼 위에 겹친 화면은 first로 먼저 받아서, 뒤에 있는 대화방까지 닫히지 않게 한다.
export const useEscape = (handler: () => void, first = false) => {
  const handlerRef = useRef(handler);
  const modalOpen = useAppSelector(
    (state) => !state.modal.get('stack').isEmpty(),
  );

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (modalOpen) {
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) {
        return;
      }

      e.preventDefault();
      handlerRef.current();
    };

    window.addEventListener('keydown', onKeyDown, { capture: first });

    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: first });
    };
  }, [modalOpen, first]);
};
