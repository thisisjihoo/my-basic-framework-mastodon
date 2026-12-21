import { useMemo } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';

import { CustomEmojiProvider } from '@/mastodon/components/emoji/context';
import { EmojiHTML } from '@/mastodon/components/emoji/html';
import { Icon } from '@/mastodon/components/icon';
import { useElementHandledLink } from '@/mastodon/components/status/handled_link';
import { useFieldHtml } from '@/mastodon/features/account_timeline/hooks/useFieldHtml';
import { cleanExtraEmojis } from '@/mastodon/features/emoji/normalize';
import { useAccount } from '@/mastodon/hooks/useAccount';
import type { OnElementHandler } from '@/mastodon/utils/html';
import CheckIcon from '@/material-icons/400-24px/check.svg?react';
import LinkIcon from '@/svg-icons/link.svg?react';
import TagIcon from '@/svg-icons/tag.svg?react';

const messages = defineMessages({
  verified: {
    id: 'account.link_verified_on',
    defaultMessage: 'Ownership of this link was checked on {date}',
  },
});

const dateFormatOptions: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

// 프로필 추가 항목: 한 줄에 하나씩, 앞에 아이콘(내용이 링크면 링크, 글이면 태그)을 달고
// 라벨과 내용 사이를 연한 세로선으로 나눈다(2026-12-18 사용자 요청, 처음 시안은 2열). 긴 값은 줄을 바꿔 모두 보여 준다.
export const ProfileFields: React.FC<{ accountId: string }> = ({
  accountId,
}) => {
  const intl = useIntl();
  const account = useAccount(accountId);
  const emojis = useMemo(
    () => cleanExtraEmojis(account?.emojis),
    [account?.emojis],
  );
  const { onElement } = useElementHandledLink({ hashtagAccountId: accountId });

  if (!account || account.fields.size === 0) {
    return null;
  }

  const shortcodes = Object.keys(emojis ?? {});
  const hasCustomEmoji = (text?: string | null) =>
    shortcodes.some((code) => text?.includes(`:${code}:`));

  return (
    <CustomEmojiProvider emojis={emojis}>
      <dl className='community-profile__fields'>
        {account.fields.map((field, index) => {
          const link = isLink(field.value_emojified);
          // 라벨이나 내용 중 하나만 적은 항목은 빈 칸과 세로선을 그리지 않는다.
          const hasName = field.name.trim() !== '';
          const hasValue =
            (field.value_plain ?? '').trim() !== '' || !!field.verified_at;

          return (
            <div key={index} className='community-profile__field'>
              <Icon
                id={link ? 'link' : 'tag'}
                icon={link ? LinkIcon : TagIcon}
                className='community-profile__field-icon'
                noFill
              />
              {hasName && (
                <dt>
                  <FieldHTML
                    html={field.name_emojified}
                    hasCustomEmoji={hasCustomEmoji(field.name)}
                    onElement={onElement}
                  />
                </dt>
              )}
              {hasValue && (
                <dd
                  className={classNames({
                    'community-profile__field-value--alone': !hasName,
                  })}
                >
                  <FieldHTML
                    html={field.value_emojified}
                    hasCustomEmoji={hasCustomEmoji(field.value_plain)}
                    onElement={onElement}
                  />
                  {field.verified_at && (
                    <Icon
                      id='verified'
                      icon={CheckIcon}
                      className='community-profile__verified'
                      aria-label={intl.formatMessage(messages.verified, {
                        date: intl.formatDate(
                          field.verified_at,
                          dateFormatOptions,
                        ),
                      })}
                    />
                  )}
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </CustomEmojiProvider>
  );
};

// 내용에 링크가 들어 있으면 링크 항목으로 본다(서버가 주소를 <a>로 바꿔 보낸다).
// 해시태그(#태그)와 멘션(@아이디)도 <a class="... mention ...">로 오므로 링크로 치지 않는다.
const isLink = (html: string) =>
  (html.match(/<a\s[^>]*>/gi) ?? []).some(
    (tag) => !/class="[^"]*\bmention\b/i.test(tag),
  );

const FieldHTML: React.FC<{
  html: string;
  hasCustomEmoji: boolean;
  onElement: OnElementHandler;
}> = ({ html, hasCustomEmoji, onElement }) => {
  const handleElement = useFieldHtml(hasCustomEmoji, onElement);

  return (
    <EmojiHTML
      as='span'
      className='translate'
      htmlString={html}
      onElement={handleElement}
    />
  );
};
