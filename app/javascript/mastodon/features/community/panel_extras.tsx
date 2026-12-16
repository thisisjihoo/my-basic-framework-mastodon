import { FormattedMessage } from 'react-intl';

import { Link } from 'react-router-dom';

import { source_url, termsOfServiceEnabled } from 'mastodon/initial_state';

// 오른쪽 패널 위쪽의 검색 버튼(시안: 회색 둥근 버튼, 누르면 검색 화면).
export const PanelSearchButton: React.FC = () => (
  <Link to='/search' className='community-panel-search'>
    <svg viewBox='0 0 24 24' aria-hidden='true'>
      <circle cx='11' cy='11' r='7' />
      <path d='M16 16l5 5' />
    </svg>
    <FormattedMessage id='navigation_bar.search' defaultMessage='Search' />
  </Link>
);

// 공식 링크 모음 대신 남기는 작은 줄.
// AGPL이라 이용자가 소스 코드를 받을 수 있는 링크는 화면에 남겨 둔다.
export const PanelFooter: React.FC = () => (
  <footer className='community-panel-footer'>
    <Link to='/about'>
      <FormattedMessage
        id='community.panel.about'
        defaultMessage='About this server'
      />
    </Link>
    {' · '}
    <Link to='/privacy-policy'>
      <FormattedMessage
        id='footer.privacy_policy'
        defaultMessage='Privacy policy'
      />
    </Link>
    {termsOfServiceEnabled && (
      <>
        {' · '}
        <Link to='/terms-of-service'>
          <FormattedMessage
            id='footer.terms_of_service'
            defaultMessage='Terms of service'
          />
        </Link>
      </>
    )}
    {' · '}
    <a href={source_url} rel='noopener' target='_blank'>
      <FormattedMessage
        id='footer.source_code'
        defaultMessage='View source code'
      />
    </a>
  </footer>
);
