import type { StatusVisibility } from '@/mastodon/models/status';
import { PERMISSION_MANAGE_USERS } from '@/mastodon/permissions';

import { buildStatusMenu } from '../status_menu';

const intl = {
  formatMessage: ({ id }: { id: string }) => id,
} as unknown as Parameters<typeof buildStatusMenu>[0]['intl'];

const noop = () => undefined;

const base = {
  intl,
  statusId: '10',
  accountId: '2',
  username: 'chara_a',
  visibility: 'private' as StatusVisibility,
  signedIn: true,
  permissions: 0,
  writtenByMe: false,
  pinned: false,
  mentionsOthers: false,
  mutingConversation: false,
  muting: false,
  blocking: false,
  isQuotingMe: false,
  actions: {
    open: noop,
    copy: noop,
    pin: noop,
    edit: noop,
    delete: noop,
    redraft: noop,
    muteConversation: noop,
    quotePolicy: noop,
    mention: noop,
    direct: noop,
    revokeQuote: noop,
    unmute: noop,
    block: noop,
    filter: noop,
    report: noop,
  },
};

const labels = (options: Partial<Parameters<typeof buildStatusMenu>[0]>) =>
  buildStatusMenu({ ...base, ...options }).map((item) =>
    item && 'text' in item ? item.text : null,
  );

describe('buildStatusMenu', () => {
  it('shows my menu in the designed order', () => {
    expect(labels({ writtenByMe: true })).toEqual([
      'status.pin',
      'status.edit',
      'status.mute_conversation',
      'status.open',
      'status.copy',
      'status.delete',
      'status.redraft',
    ]);
  });

  it('only offers the quote policy where others can quote', () => {
    const policy = 'status.quote_policy_change';
    const mine = { writtenByMe: true };

    expect(labels({ ...mine, visibility: 'public' })).toContain(policy);
    expect(labels({ ...mine, visibility: 'unlisted' })).toContain(policy);
    expect(labels({ ...mine, visibility: 'private' })).not.toContain(policy);
  });

  it('cannot pin a direct message', () => {
    expect(labels({ writtenByMe: true, visibility: 'direct' })).not.toContain(
      'status.pin',
    );
  });

  it('cannot pin a post that mentions others, but can unpin it', () => {
    const mine = { writtenByMe: true, mentionsOthers: true };

    expect(labels(mine)).not.toContain('status.pin');
    expect(labels({ ...mine, pinned: true })).toContain('status.unpin');
  });

  it('switches pin and conversation items by state', () => {
    const items = labels({
      writtenByMe: true,
      pinned: true,
      mutingConversation: true,
    });

    expect(items).toContain('status.unpin');
    expect(items).not.toContain('status.pin');
    expect(items).toContain('status.unmute_conversation');
  });

  it('shows the menu of other people without account mute', () => {
    expect(labels({})).toEqual([
      'status.open',
      'status.copy',
      'status.mention',
      'status.direct',
      'account.block',
      'status.filter',
      'status.report',
    ]);
  });

  it('only lets previously muted accounts be unmuted', () => {
    expect(labels({ muting: true })).toContain('account.unmute');
  });

  it('shows moderation links only with the permission', () => {
    expect(labels({})).not.toContain('status.admin_account');
    expect(labels({ permissions: PERMISSION_MANAGE_USERS })).toContain(
      'status.admin_account',
    );
    expect(
      labels({ permissions: PERMISSION_MANAGE_USERS, writtenByMe: true }),
    ).not.toContain('status.admin_account');
  });

  it('leaves only open and copy when signed out', () => {
    expect(labels({ signedIn: false, writtenByMe: true })).toEqual([
      'status.open',
      'status.copy',
    ]);
  });

  it('leaves out items without an action', () => {
    const actions = { ...base.actions, open: undefined, filter: undefined };
    const items = labels({ actions });

    expect(items).not.toContain('status.open');
    expect(items).not.toContain('status.filter');
  });
});
