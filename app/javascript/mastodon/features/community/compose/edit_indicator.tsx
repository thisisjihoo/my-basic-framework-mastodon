import { useCallback } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import type { List as ImmutableList } from 'immutable';

import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import { cancelReplyCompose } from 'mastodon/actions/compose';
import { IconButton } from 'mastodon/components/icon_button';
import { EmbeddedStatusContent } from 'mastodon/features/notifications_v2/components/embedded_status_content';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { Collapsible } from './collapsible';

const messages = defineMessages({
  close: { id: 'community.compose.close_edit', defaultMessage: 'Close edit' },
});

// 수정할 때 위에 보이는 "수정 전" 글(회색)과 "수정 중" 표시.
export const EditIndicator: React.FC = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const id = useAppSelector(
    (state) => state.compose.get('id') as string | null,
  );
  const status = useAppSelector((state) =>
    id ? state.statuses.get(id) : undefined,
  );

  const handleClose = useCallback(() => {
    dispatch(cancelReplyCompose());
  }, [dispatch]);

  if (!status) {
    return null;
  }

  const spoilerText = status.get('spoiler_text') as string;
  const mediaCount = (status.get('media_attachments') as ImmutableList<unknown>)
    .size;
  const hasPoll = !!status.get('poll');

  return (
    <div className='community-edit'>
      <div className='community-edit__before'>
        <div className='community-edit__gutter' aria-hidden='true'>
          <span className='community-edit__dot' />
          <span className='community-edit__line' />
        </div>

        <div className='community-edit__main'>
          <b className='community-edit__label'>
            <FormattedMessage
              id='community.compose.before_edit'
              defaultMessage='Before edit'
            />
          </b>
          {spoilerText && (
            <div className='community-edit__cw'>
              <FormattedMessage
                id='community.compose.content_warning'
                defaultMessage='Content warning: {text}'
                values={{ text: spoilerText }}
              />
            </div>
          )}
          <Collapsible key={status.get('id') as string}>
            <EmbeddedStatusContent
              className='community-edit__content translate'
              status={status}
            />
          </Collapsible>
          {(mediaCount > 0 || hasPoll) && (
            <div className='community-edit__extra'>
              {mediaCount > 0 && (
                <FormattedMessage
                  id='community.compose.has_attachment'
                  defaultMessage='Has attachments'
                />
              )}
              {mediaCount > 0 && hasPoll && ' · '}
              {hasPoll && (
                <FormattedMessage
                  id='community.compose.has_poll'
                  defaultMessage='Has a poll'
                />
              )}
            </div>
          )}
        </div>

        <IconButton
          className='community-compose__close'
          title={intl.formatMessage(messages.close)}
          icon='times'
          iconComponent={CloseIcon}
          onClick={handleClose}
        />
      </div>

      <div className='community-edit__now'>
        <span className='community-edit__gutter' aria-hidden='true'>
          <span className='community-edit__dot community-edit__dot--now' />
        </span>
        <b>
          <FormattedMessage
            id='community.compose.editing'
            defaultMessage='Editing'
          />
        </b>
      </div>
    </div>
  );
};
