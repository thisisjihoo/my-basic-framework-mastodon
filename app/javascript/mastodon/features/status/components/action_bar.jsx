import PropTypes from 'prop-types';
import { PureComponent } from 'react';

import { defineMessages } from 'react-intl';

import ImmutablePropTypes from 'react-immutable-proptypes';
import { Link } from 'react-router-dom';
import { connect } from 'react-redux';

import MoreHorizIcon from '@/material-icons/400-24px/more_horiz.svg?react';
import BookmarkIcon from '@/svg-icons/bookmark_fill.svg?react';
import BookmarkBorderIcon from '@/svg-icons/bookmark.svg?react';
// 답글은 원글·답글 상관없이 말풍선 하나로 보여 준다(시안).
import ReplyIcon from '@/svg-icons/chat_bubble.svg?react';
import StarIcon from '@/svg-icons/heart_fill.svg?react';
import StarBorderIcon from '@/svg-icons/heart.svg?react';
import { injectIntl } from '@/mastodon/components/intl';
import { identityContextPropShape, withIdentity } from 'mastodon/identity_context';
import { buildStatusMenu } from 'mastodon/features/community/status/status_menu';

import { AnimatedNumber } from '../../../components/animated_number';
import { IconButton } from '../../../components/icon_button';
import { Dropdown } from 'mastodon/components/dropdown_menu';
import { me, quickBoosting } from '../../../initial_state';
import { BoostButton } from '@/mastodon/components/status/boost_button';
import { quoteItemState } from '@/mastodon/components/status/boost_button_utils';
import { selectStatusConditions } from '@/mastodon/selectors/statuses';

const messages = defineMessages({
  reply: { id: 'status.reply', defaultMessage: 'Reply' },
  favourite: { id: 'status.favourite', defaultMessage: 'Favorite' },
  removeFavourite: { id: 'status.remove_favourite', defaultMessage: 'Remove from favorites' },
  bookmark: { id: 'status.bookmark', defaultMessage: 'Bookmark' },
  removeBookmark: { id: 'status.remove_bookmark', defaultMessage: 'Remove bookmark' },
  more: { id: 'community.status.menu', defaultMessage: 'Post menu' },
});

const mapStateToProps = (state, { status }) => {
  const quotedStatusId = status.getIn(['quote', 'quoted_status']);
  return ({
    relationship: state.getIn(['relationships', status.getIn(['account', 'id'])]),
    quotedAccountId: quotedStatusId ? state.getIn(['statuses', quotedStatusId, 'account']) : null,
    statusQuoteState: selectStatusConditions(state, status.get('id')),
  });
};

class ActionBar extends PureComponent {
  static propTypes = {
    identity: identityContextPropShape,
    status: ImmutablePropTypes.map.isRequired,
    relationship: ImmutablePropTypes.record,
    statusQuoteState: PropTypes.object,
    withCounters: PropTypes.bool,
    quotedAccountId: ImmutablePropTypes.string,
    onReply: PropTypes.func.isRequired,
    onReblog: PropTypes.func.isRequired,
    onFavourite: PropTypes.func.isRequired,
    onBookmark: PropTypes.func.isRequired,
    onDelete: PropTypes.func.isRequired,
    onRevokeQuote: PropTypes.func,
    onQuotePolicyChange: PropTypes.func,
    onEdit: PropTypes.func.isRequired,
    onDirect: PropTypes.func.isRequired,
    onMention: PropTypes.func.isRequired,
    onMute: PropTypes.func,
    onUnmute: PropTypes.func,
    onBlock: PropTypes.func,
    onUnblock: PropTypes.func,
    onMuteConversation: PropTypes.func,
    onReport: PropTypes.func,
    onPin: PropTypes.func,
    intl: PropTypes.object.isRequired,
  };

  handleReplyClick = () => {
    this.props.onReply(this.props.status);
  };

  handleReblogClick = (e) => {
    this.props.onReblog(this.props.status, e);
  };

  handleFavouriteClick = () => {
    this.props.onFavourite(this.props.status);
  };

  handleBookmarkClick = (e) => {
    this.props.onBookmark(this.props.status, e);
  };

  handleDeleteClick = () => {
    this.props.onDelete(this.props.status);
  };

  handleRevokeQuoteClick = () => {
    this.props.onRevokeQuote(this.props.status);
  };

  handleQuoteClick = () => {
    this.props.onQuote(this.props.status);
  };

  handleQuotePolicyChange = () => {
    this.props.onQuotePolicyChange(this.props.status);
  };

  handleRedraftClick = () => {
    this.props.onDelete(this.props.status, true);
  };

  handleEditClick = () => {
    this.props.onEdit(this.props.status);
  };

  handleDirectClick = () => {
    this.props.onDirect(this.props.status.get('account'));
  };

  handleMentionClick = () => {
    this.props.onMention(this.props.status.get('account'));
  };

  handleMuteClick = () => {
    const { status, relationship, onMute, onUnmute } = this.props;
    const account = status.get('account');

    if (relationship && relationship.get('muting')) {
      onUnmute(account);
    } else {
      onMute(account);
    }
  };

  handleBlockClick = () => {
    const { status, relationship, onBlock, onUnblock } = this.props;
    const account = status.get('account');

    if (relationship && relationship.get('blocking')) {
      onUnblock(account);
    } else {
      onBlock(status);
    }
  };

  handleConversationMuteClick = () => {
    this.props.onMuteConversation(this.props.status);
  };

  handleReport = () => {
    this.props.onReport(this.props.status);
  };

  handlePinClick = () => {
    this.props.onPin(this.props.status);
  };

  handleCopy = () => {
    const url = this.props.status.get('url');
    navigator.clipboard.writeText(url);
  };

  // 이 서버: 좁은 화면은 숫자 줄 대신 아이콘 옆에 숫자를 붙인다(withCounters, 0이면 숨김).
  // 숫자는 아이콘 버튼과 따로 두고, 넓은 화면의 숫자 줄처럼 누르면 목록(마음·부스트한 사람)이 열린다.
  // 부스트 목록은 넓은 화면과 같이 팔로워 전용·DM 글에는 링크를 걸지 않는다.
  renderCounter (count, to) {
    if (!count) {
      return null;
    }

    const number = <AnimatedNumber value={count} />;

    return to ? (
      <Link to={to} className='detailed-status__counter'>{number}</Link>
    ) : (
      <span className='detailed-status__counter'>{number}</span>
    );
  }

  render () {
    const { status, relationship, statusQuoteState, quotedAccountId, intl, withCounters } = this.props;
    const statusPath = `/@${status.getIn(['account', 'acct'])}/${status.get('id')}`;
    const { signedIn, permissions } = this.props.identity;

    const account            = status.get('account');

    // 이 서버의 글 메뉴(시안 순서와 아이콘). 피드와 함께 쓴다.
    const quoteItem = quickBoosting && signedIn ? quoteItemState(statusQuoteState) : null;
    const menu = buildStatusMenu({
      intl,
      statusId: status.get('id'),
      accountId: account.get('id'),
      username: account.get('username'),
      visibility: status.get('visibility'),
      signedIn,
      permissions,
      writtenByMe: account.get('id') === me,
      pinned: !!status.get('pinned'),
      mentionsOthers: !!status.get('community_group') || status.get('mentions').some((mention) => mention.get('id') !== me),
      mutingConversation: !!status.get('muted'),
      muting: !!relationship?.get('muting'),
      blocking: !!relationship?.get('blocking'),
      isQuotingMe: quotedAccountId === me,
      quoteItem: quoteItem ? {
        text: intl.formatMessage(quoteItem.title),
        description: quoteItem.meta ? intl.formatMessage(quoteItem.meta) : undefined,
        disabled: quoteItem.disabled,
        icon: quoteItem.iconComponent,
        action: this.handleQuoteClick,
      } : undefined,
      actions: {
        copy: this.handleCopy,
        pin: this.handlePinClick,
        edit: this.handleEditClick,
        delete: this.handleDeleteClick,
        redraft: this.handleRedraftClick,
        muteConversation: this.handleConversationMuteClick,
        quotePolicy: this.handleQuotePolicyChange,
        mention: this.handleMentionClick,
        direct: this.handleDirectClick,
        revokeQuote: this.handleRevokeQuoteClick,
        unmute: this.handleMuteClick,
        block: this.handleBlockClick,
        report: this.handleReport,
      },
    });

    let replyIcon;
    let replyIconComponent;

    if (status.get('in_reply_to_id', null) === null) {
      replyIcon = 'reply';
      replyIconComponent = ReplyIcon;
    } else {
      replyIcon = 'reply-all';
      replyIconComponent = ReplyIcon;
    }

    const bookmarkTitle = intl.formatMessage(status.get('bookmarked') ? messages.removeBookmark : messages.bookmark);
    const favouriteTitle = intl.formatMessage(status.get('favourited') ? messages.removeFavourite : messages.favourite);

    return (
      <div className='detailed-status__action-bar'>
        <div className='detailed-status__button'><IconButton title={intl.formatMessage(messages.reply)} icon={status.get('in_reply_to_account_id') === status.getIn(['account', 'id']) ? 'reply' : replyIcon} iconComponent={status.get('in_reply_to_account_id') === status.getIn(['account', 'id']) ? ReplyIcon : replyIconComponent}  onClick={this.handleReplyClick} />{withCounters && this.renderCounter(status.get('replies_count'))}</div>
        <div className='detailed-status__button'>
          <BoostButton statusId={status.get('id')} />
          {withCounters && this.renderCounter(status.get('reblogs_count') + status.get('quotes_count'), ['private', 'direct'].includes(status.get('visibility')) ? undefined : `${statusPath}/reblogs`)}
        </div>
        <div className='detailed-status__button'><IconButton className='star-icon' animate active={status.get('favourited')} title={favouriteTitle} icon='star' iconComponent={status.get('favourited') ? StarIcon : StarBorderIcon} onClick={this.handleFavouriteClick} />{withCounters && this.renderCounter(status.get('favourites_count'), `${statusPath}/favourites`)}</div>
        <div className='detailed-status__button'><IconButton className='bookmark-icon' disabled={!signedIn} active={status.get('bookmarked')} title={bookmarkTitle} icon='bookmark' iconComponent={status.get('bookmarked') ? BookmarkIcon : BookmarkBorderIcon} onClick={this.handleBookmarkClick} /></div>

        <div className='detailed-status__action-bar-dropdown'>
          <Dropdown icon='ellipsis-h' iconComponent={MoreHorizIcon} status={status} items={menu} direction='left' title={intl.formatMessage(messages.more)} />
        </div>
      </div>
    );
  }

}

export default connect(mapStateToProps)(withIdentity(injectIntl(ActionBar)));
