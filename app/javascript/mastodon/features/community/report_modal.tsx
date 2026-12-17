import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ChangeEventHandler, FC, SubmitEventHandler } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';

import { length, substring } from 'stringz';

import { blockAccount } from '@/mastodon/actions/accounts';
import { submitReport } from '@/mastodon/actions/reports';
import { fetchServer } from '@/mastodon/actions/server';
import { Avatar } from '@/mastodon/components/avatar';
import { DisplayName } from '@/mastodon/components/display_name';
import { Icon } from '@/mastodon/components/icon';
import { IconButton } from '@/mastodon/components/icon_button';
import { useAccount } from '@/mastodon/hooks/useAccount';
import { useRelationship } from '@/mastodon/hooks/useRelationship';
import { useStatus } from '@/mastodon/hooks/useStatus';
import { useAppDispatch, useAppSelector } from '@/mastodon/store';
import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import CheckIcon from '@/material-icons/400-24px/done.svg?react';

// 서버의 Report::COMMENT_SIZE_LIMIT
const COMMENT_LIMIT = 1000;
const SNIPPET_LIMIT = 90;

const REASONS = ['dislike', 'spam', 'rule', 'other'] as const;
type Reason = (typeof REASONS)[number];

const messages = defineMessages({
  close: { id: 'lightbox.close', defaultMessage: 'Close' },
  note: {
    id: 'community.report.note',
    defaultMessage: 'What the operators should know (optional)',
  },
  placeholder: {
    id: 'community.report.note_placeholder',
    defaultMessage: 'Describe what happened',
  },
  dislike: {
    id: 'community.report.reason.dislike',
    defaultMessage: 'I don’t want to see this',
  },
  dislike_hint: {
    id: 'community.report.reason.dislike_hint',
    defaultMessage: 'It is not a post I want to see.',
  },
  spam: {
    id: 'community.report.reason.spam',
    defaultMessage: 'Spam or advertising',
  },
  spam_hint: {
    id: 'community.report.reason.spam_hint',
    defaultMessage: 'Unrelated promotion or repeated posts.',
  },
  rule: {
    id: 'community.report.reason.rule',
    defaultMessage: 'It breaks the server rules',
  },
  rule_hint: {
    id: 'community.report.reason.rule_hint',
    defaultMessage: 'Harassment, hate, exposing someone’s information, etc.',
  },
  other: {
    id: 'community.report.reason.other',
    defaultMessage: 'Something else',
  },
  other_hint: {
    id: 'community.report.reason.other_hint',
    defaultMessage: 'A problem that is not listed above.',
  },
});

const useServerRules = () => {
  const locale = useIntl().locale;
  const rules = useAppSelector((state) => state.server.server.item?.rules);

  return (rules ?? []).map(({ id, text, translations }) => ({
    id,
    text:
      translations?.[locale]?.text ??
      translations?.[locale.split('-')[0] ?? '']?.text ??
      text,
  }));
};

// 이 서버의 신고 창(시안 ReportForm, ReportDone). 공식은 여러 단계지만 한 화면에서 끝낸다.
// 공식 신고 창(features/ui/components/report_modal.jsx)은 쓰지 않는다.
const ReportModal: FC<{
  accountId: string;
  statusId?: string;
  onClose: () => void;
}> = ({ accountId, statusId, onClose }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const account = useAccount(accountId);
  const relationship = useRelationship(accountId);
  const status = useStatus(statusId);
  const rules = useServerRules();
  const titleId = useId();

  const [reason, setReason] = useState<Reason | null>(null);
  const [ruleIds, setRuleIds] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'form' | 'sending' | 'error' | 'done'>(
    'form',
  );
  const doneRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    void dispatch(fetchServer());
  }, [dispatch]);

  useEffect(() => {
    if (state === 'done') doneRef.current?.focus();
  }, [state]);

  const handleReason: ChangeEventHandler<HTMLInputElement> = useCallback(
    ({ target }) => {
      setReason(target.value as Reason);
    },
    [],
  );

  const handleRule: ChangeEventHandler<HTMLInputElement> = useCallback(
    ({ target: { value, checked } }) => {
      setRuleIds((ids) =>
        checked ? [...ids, value] : ids.filter((id) => id !== value),
      );
    },
    [],
  );

  const handleNote: ChangeEventHandler<HTMLTextAreaElement> = useCallback(
    ({ target }) => {
      setNote(target.value);
    },
    [],
  );

  const handleBlock = useCallback(() => {
    dispatch(blockAccount(accountId));
    onClose();
  }, [accountId, dispatch, onClose]);

  const asksForRules = reason === 'rule' && rules.length > 0;

  // 서버의 신고 분류에 없는 사유는 '기타'로 보내고, 운영진이 알 수 있게 내용 앞에 적는다.
  const prefix =
    reason === 'dislike' || (reason === 'rule' && !asksForRules)
      ? `[${intl.formatMessage(messages[reason])}] `
      : '';

  const canSend =
    reason !== null &&
    state !== 'sending' &&
    (!asksForRules || ruleIds.length > 0);

  const handleSubmit: SubmitEventHandler = useCallback(
    (event) => {
      event.preventDefault();
      if (!canSend) return;

      setState('sending');
      dispatch(
        submitReport(
          {
            account_id: accountId,
            status_ids: statusId ? [statusId] : [],
            comment: `${prefix}${note.trim()}`.trim(),
            category: asksForRules
              ? 'violation'
              : reason === 'spam'
                ? 'spam'
                : 'other',
            rule_ids: asksForRules ? ruleIds : [],
          },
          () => {
            setState('done');
          },
          () => {
            setState('error');
          },
        ),
      );
    },
    [
      accountId,
      asksForRules,
      canSend,
      dispatch,
      note,
      prefix,
      reason,
      ruleIds,
      statusId,
    ],
  );

  if (!account) {
    return null;
  }

  const handle = `@${account.acct}`;

  if (state === 'done') {
    return (
      <div
        className='modal-root__modal community-report community-report--done'
        role='dialog'
        aria-labelledby={titleId}
      >
        <span className='community-report__check'>
          <Icon id='check' icon={CheckIcon} />
        </span>
        <h1 id={titleId} ref={doneRef} tabIndex={-1}>
          <FormattedMessage
            id='community.report.done'
            defaultMessage='Report sent'
          />
        </h1>
        <p>
          {relationship?.blocking ? (
            <FormattedMessage
              id='community.report.done_hint_blocked'
              defaultMessage='The operators will look into it.'
            />
          ) : (
            <FormattedMessage
              id='community.report.done_hint'
              defaultMessage='The operators will look into it. You can also hide posts of this account.'
            />
          )}
        </p>
        {!relationship?.blocking && (
          <button
            type='button'
            className='community-report__button community-report__button--block'
            onClick={handleBlock}
          >
            <FormattedMessage
              id='community.report.block'
              defaultMessage='Block {name}'
              values={{ name: handle }}
            />
          </button>
        )}
        <button
          type='button'
          className='community-report__button community-report__button--close'
          onClick={onClose}
        >
          {intl.formatMessage(messages.close)}
        </button>
      </div>
    );
  }

  // 경고가 붙은 글은 내용을 드러내지 않고 경고 문구만 보여 준다.
  const text = status?.spoiler_text
    ? intl.formatMessage(
        {
          id: 'community.compose.content_warning',
          defaultMessage: 'Content warning: {text}',
        },
        { text: status.spoiler_text },
      )
    : (status?.search_index ?? '').trim();
  const snippet =
    length(text) > SNIPPET_LIMIT
      ? `${substring(text, 0, SNIPPET_LIMIT)}…`
      : text;

  return (
    <div
      className='modal-root__modal community-report'
      role='dialog'
      aria-labelledby={titleId}
    >
      <div className='community-report__header'>
        <IconButton
          title={intl.formatMessage(messages.close)}
          icon='times'
          iconComponent={CloseIcon}
          onClick={onClose}
        />
        <h1 id={titleId}>
          <FormattedMessage
            id='community.report.title'
            defaultMessage='Report'
          />
        </h1>
      </div>

      <form className='community-report__body' onSubmit={handleSubmit}>
        <div className='community-report__target'>
          <Avatar account={account} size={40} />
          <div>
            <DisplayName account={account} variant='simple' />{' '}
            <span className='community-report__handle'>{handle}</span>
            {snippet && <p>{snippet}</p>}
          </div>
        </div>

        <fieldset className='community-report__reasons'>
          <legend>
            <FormattedMessage
              id='community.report.question'
              defaultMessage='What is the problem?'
            />
          </legend>
          {REASONS.map((value) => (
            <div
              key={value}
              className={classNames('community-report__reason', {
                'community-report__reason--selected': reason === value,
              })}
            >
              {/* 글자가 변수라서 규칙이 알아보지 못한다. */}
              {/* eslint-disable-next-line jsx-a11y/label-has-associated-control */}
              <label>
                <input
                  type='radio'
                  name='reason'
                  value={value}
                  checked={reason === value}
                  onChange={handleReason}
                />
                <span>
                  <strong>{intl.formatMessage(messages[value])}</strong>
                  <span className='community-report__hint'>
                    {intl.formatMessage(messages[`${value}_hint`])}
                  </span>
                </span>
              </label>
              {value === 'rule' && asksForRules && (
                <fieldset className='community-report__rules'>
                  <legend>
                    <FormattedMessage
                      id='community.report.rules'
                      defaultMessage='Pick the broken rules'
                    />
                  </legend>
                  {rules.map((rule) => (
                    <label key={rule.id} htmlFor={`${titleId}-${rule.id}`}>
                      <input
                        id={`${titleId}-${rule.id}`}
                        type='checkbox'
                        value={rule.id}
                        checked={ruleIds.includes(rule.id)}
                        onChange={handleRule}
                      />
                      <span>{rule.text}</span>
                    </label>
                  ))}
                </fieldset>
              )}
            </div>
          ))}
        </fieldset>

        <label className='community-report__note'>
          {intl.formatMessage(messages.note)}
          <textarea
            value={note}
            maxLength={COMMENT_LIMIT - prefix.length}
            placeholder={intl.formatMessage(messages.placeholder)}
            onChange={handleNote}
          />
        </label>

        {state === 'error' && (
          <p className='community-report__error' role='alert'>
            <FormattedMessage
              id='community.report.error'
              defaultMessage='The report was not sent. Please try again in a moment.'
            />
          </p>
        )}

        <button
          type='submit'
          className='community-report__button community-report__button--send'
          disabled={!canSend}
        >
          <FormattedMessage
            id='community.report.send'
            defaultMessage='Send report'
          />
        </button>
        <p className='community-report__hint community-report__privacy'>
          <FormattedMessage
            id='community.report.privacy'
            defaultMessage='Only the operators see reports. The other person is not told.'
          />
        </p>
      </form>
    </div>
  );
};

// eslint-disable-next-line import/no-default-export
export default ReportModal;
