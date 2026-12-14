export const toServerSideType = (columnType: string) => {
  switch (columnType) {
    case 'home':
    case 'notifications':
    case 'public':
    case 'thread':
    case 'account':
      return columnType;
    case 'detailed':
      return 'thread';
    // 커뮤 서버: 퍼블릭 탭(home_public)과 답장할 멘션은 홈 피드에서 고른 글이라 홈 필터를 쓴다.
    case 'bookmarks':
    case 'favourites':
    case 'home_public':
    case 'pending_mentions':
      return 'home';
    default:
      if (columnType.includes('list:')) {
        return 'home';
      } else {
        return 'public'; // community, account, hashtag
      }
  }
};
