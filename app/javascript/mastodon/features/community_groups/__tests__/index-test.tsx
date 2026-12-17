import { IntlProvider } from 'react-intl';

import { MemoryRouter } from 'react-router-dom';

import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import type { ApiCommunityGroupJSON } from 'mastodon/api_types/community_groups';

import { GroupList } from '../list';
import { NameField } from '../name_field';

const renderWith = (children: React.ReactNode) =>
  render(
    <MemoryRouter>
      <IntlProvider locale='en' messages={{}}>
        {children}
      </IntlProvider>
    </MemoryRouter>,
  );

const groups: ApiCommunityGroupJSON[] = [{ id: '1', name: '그룹A' }];

describe('<GroupList />', () => {
  it('권한자에게는 인원수 없이 안내를 보여 준다', () => {
    renderWith(<GroupList groups={groups} isOperator={false} />);

    expect(screen.getByText(/Only the operator can see/)).toBeTruthy();
    expect(screen.queryByText(/\d+ member/)).toBeNull();
    expect(screen.getByText('그룹A').closest('a')?.getAttribute('href')).toBe(
      '/groups/1',
    );
  });

  it('운영 계정에게는 인원수를 보여 준다', () => {
    renderWith(
      <GroupList
        groups={groups.map((group) => ({ ...group, members_count: 3 }))}
        isOperator
      />,
    );

    expect(screen.getByText('3 members')).toBeTruthy();
    expect(screen.queryByText(/Only the operator can see/)).toBeNull();
  });
});

describe('<NameField />', () => {
  it('공백은 지우고 오류를 입력칸에 붙인다', () => {
    const handleChange = vi.fn();
    renderWith(
      <NameField id='n' value='' error='사용 중' onChange={handleChange} />,
    );

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '그룹 A' } });

    expect(handleChange).toHaveBeenCalledWith('그룹A');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('사용 중');
  });
});
