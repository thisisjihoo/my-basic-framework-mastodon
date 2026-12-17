import { useCallback } from 'react';

import { openModal } from 'mastodon/actions/modal';
import { useAppDispatch } from 'mastodon/store';

export const useOpenAccountSwitcher = () => {
  const dispatch = useAppDispatch();

  return useCallback(() => {
    dispatch(openModal({ modalType: 'ACCOUNT_SWITCHER', modalProps: {} }));
  }, [dispatch]);
};
