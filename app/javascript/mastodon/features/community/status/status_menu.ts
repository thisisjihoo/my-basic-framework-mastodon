import type { IntlShape } from 'react-intl';
import { defineMessages } from 'react-intl';

import type { IconProp } from '@/mastodon/components/icon';
import type { MenuItem } from '@/mastodon/models/dropdown_menu';
import type { StatusVisibility } from '@/mastodon/models/status';
import { PERMISSION_MANAGE_USERS } from '@/mastodon/permissions';
import AtIcon from '@/material-icons/400-24px/alternate_email.svg?react';
import BlockIcon from '@/material-icons/400-24px/block.svg?react';
import DeleteIcon from '@/material-icons/400-24px/delete.svg?react';
import ArticleIcon from '@/material-icons/400-24px/description.svg?react';
import EditIcon from '@/material-icons/400-24px/edit.svg?react';
import FilterIcon from '@/material-icons/400-24px/filter_alt.svg?react';
import FlagIcon from '@/material-icons/400-24px/flag.svg?react';
import QuoteIcon from '@/material-icons/400-24px/format_quote.svg?react';
import LinkIcon from '@/material-icons/400-24px/link.svg?react';
import MailIcon from '@/material-icons/400-24px/mail.svg?react';
import NotificationsIcon from '@/material-icons/400-24px/notifications.svg?react';
import PinIcon from '@/material-icons/400-24px/push_pin.svg?react';
import RedraftIcon from '@/material-icons/400-24px/refresh.svg?react';
import ShieldIcon from '@/material-icons/400-24px/shield_question.svg?react';
import NotificationsOffIcon from '@/svg-icons/bell_off.svg?react';

const messages = defineMessages({
  delete: { id: 'status.delete', defaultMessage: 'Delete' },
  redraft: { id: 'status.redraft', defaultMessage: 'Delete & re-draft' },
  edit: { id: 'status.edit', defaultMessage: 'Edit' },
  direct: { id: 'status.direct', defaultMessage: 'Privately mention @{name}' },
  mention: { id: 'status.mention', defaultMessage: 'Mention @{name}' },
  block: { id: 'account.block', defaultMessage: 'Block @{name}' },
  unblock: { id: 'account.unblock', defaultMessage: 'Unblock @{name}' },
  unmute: { id: 'account.unmute', defaultMessage: 'Unmute @{name}' },
  open: { id: 'status.open', defaultMessage: 'Expand this status' },
  report: { id: 'status.report', defaultMessage: 'Report @{name}' },
  muteConversation: {
    id: 'status.mute_conversation',
    defaultMessage: 'Mute conversation',
  },
  unmuteConversation: {
    id: 'status.unmute_conversation',
    defaultMessage: 'Unmute conversation',
  },
  pin: { id: 'status.pin', defaultMessage: 'Pin on profile' },
  unpin: { id: 'status.unpin', defaultMessage: 'Unpin from profile' },
  copy: { id: 'status.copy', defaultMessage: 'Copy link to post' },
  filter: { id: 'status.filter', defaultMessage: 'Filter this post' },
  revokeQuote: {
    id: 'status.revoke_quote',
    defaultMessage: 'Remove my post from @{name}’s post',
  },
  quotePolicyChange: {
    id: 'status.quote_policy_change',
    defaultMessage: 'Change who can quote',
  },
  adminAccount: {
    id: 'status.admin_account',
    defaultMessage: 'Open moderation interface for @{name}',
  },
  adminStatus: {
    id: 'status.admin_status',
    defaultMessage: 'Open this post in the moderation interface',
  },
});

// 누르면 할 일. 넘기지 않은 항목은 메뉴에 나오지 않는다.
export interface StatusMenuActions {
  open?: () => void;
  copy: () => void;
  pin: () => void;
  edit: () => void;
  delete: () => void;
  redraft: () => void;
  muteConversation: () => void;
  quotePolicy: () => void;
  mention: () => void;
  direct: () => void;
  revokeQuote: () => void;
  unmute: () => void;
  block: () => void;
  filter?: () => void;
  report: () => void;
}

interface StatusMenuOptions {
  intl: Pick<IntlShape, 'formatMessage'>;
  statusId: string;
  accountId: string;
  username: string;
  visibility: StatusVisibility;
  signedIn: boolean;
  permissions: number;
  writtenByMe: boolean;
  pinned: boolean;
  // 다른 사람을 멘션한 글(답글 포함)
  mentionsOthers: boolean;
  mutingConversation: boolean;
  muting: boolean;
  blocking: boolean;
  isQuotingMe: boolean;
  // 남의 글에도 "이 대화 뮤트"를 보여 줄지(알림 화면)
  withConversationMute?: boolean;
  // 부스트 버튼이 바로 부스트하게 설정한 사람에게만 있는 "인용" 항목
  quoteItem?: MenuItem;
  actions: StatusMenuActions;
}

// 이 서버의 글 메뉴(시안 PostMenuMine, PostMenuOther). 피드와 상세가 함께 쓴다.
// 공식 메뉴에서 공유, 퍼가기, 원본 페이지, 도메인 차단은 뺐다(연합을 쓰지 않는 비공개 서버).
export function buildStatusMenu({
  intl,
  statusId,
  accountId,
  username,
  visibility,
  signedIn,
  permissions,
  writtenByMe,
  pinned,
  mentionsOthers,
  mutingConversation,
  muting,
  blocking,
  isQuotingMe,
  withConversationMute = false,
  quoteItem,
  actions,
}: StatusMenuOptions): MenuItem[] {
  const values = { name: username };
  const item = (
    message: { id: string; defaultMessage: string },
    icon: IconProp,
    action: () => void,
    dangerous = false,
  ): MenuItem => ({
    text: intl.formatMessage(message, values),
    icon,
    iconId: message.id.replace('.', '-'),
    action,
    dangerous,
  });

  const common: MenuItem[] = [];
  if (actions.open) {
    common.push(item(messages.open, ArticleIcon, actions.open));
  }
  common.push(item(messages.copy, LinkIcon, actions.copy));

  if (!signedIn) {
    return common;
  }

  if (quoteItem) {
    common.push(quoteItem);
  }

  const conversation = item(
    mutingConversation
      ? messages.unmuteConversation
      : messages.muteConversation,
    mutingConversation ? NotificationsIcon : NotificationsOffIcon,
    actions.muteConversation,
  );

  if (writtenByMe) {
    const menu: MenuItem[] = [];

    // 시안: 멘션한 글은 고정할 수 없다(프로필 게시물 탭은 멘션 없는 글만 보여 준다).
    // 이미 고정된 글은 풀 수 있어야 한다.
    if (pinned || (visibility !== 'direct' && !mentionsOthers)) {
      menu.push(
        item(pinned ? messages.unpin : messages.pin, PinIcon, actions.pin),
      );
    }
    menu.push(item(messages.edit, EditIcon, actions.edit), conversation);
    if (visibility === 'public' || visibility === 'unlisted') {
      menu.push(
        item(messages.quotePolicyChange, QuoteIcon, actions.quotePolicy),
      );
    }

    return [
      ...menu,
      ...common,
      item(messages.delete, DeleteIcon, actions.delete, true),
      item(messages.redraft, RedraftIcon, actions.redraft, true),
    ];
  }

  const menu: MenuItem[] = [
    ...common,
    item(messages.mention, AtIcon, actions.mention),
    item(messages.direct, MailIcon, actions.direct),
  ];

  if (withConversationMute) {
    menu.push(conversation);
  }
  if (isQuotingMe) {
    menu.push(item(messages.revokeQuote, QuoteIcon, actions.revokeQuote, true));
  }
  // 이 서버에는 계정 뮤트가 없다(차단만 둔다). 예전에 뮤트한 계정만 풀 수 있게 남긴다.
  if (muting) {
    menu.push(item(messages.unmute, NotificationsIcon, actions.unmute));
  }
  menu.push(
    blocking
      ? item(messages.unblock, BlockIcon, actions.block)
      : item(messages.block, BlockIcon, actions.block, true),
  );
  if (actions.filter) {
    menu.push(item(messages.filter, FilterIcon, actions.filter, true));
  }
  menu.push(item(messages.report, FlagIcon, actions.report, true));

  if ((permissions & PERMISSION_MANAGE_USERS) === PERMISSION_MANAGE_USERS) {
    menu.push(
      {
        text: intl.formatMessage(messages.adminAccount, values),
        icon: ShieldIcon,
        iconId: 'admin-account',
        href: `/admin/accounts/${accountId}`,
      },
      {
        text: intl.formatMessage(messages.adminStatus),
        icon: ShieldIcon,
        iconId: 'admin-status',
        href: `/admin/accounts/${accountId}/statuses/${statusId}`,
      },
    );
  }

  return menu;
}
