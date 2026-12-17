import api from 'mastodon/api';
import type { ApiAccountJSON } from 'mastodon/api_types/accounts';

interface BrowserAccountsJSON {
  accounts: ApiAccountJSON[];
  max: number;
}

// 계정 전환은 API 토큰이 아니라 브라우저 쿠키로 동작한다(Auth::AccountsController).
const request = async <T>(method: 'get' | 'post' | 'put' | 'delete', id = '') =>
  (
    await api(false).request<T>({
      method,
      url: `/auth/accounts${id && `/${id}`}`,
      headers: { Accept: 'application/json' },
    })
  ).data;

interface Redirect {
  redirect_to: string;
}

export const apiGetBrowserAccounts = () => request<BrowserAccountsJSON>('get');

export const apiAddBrowserAccount = () => request<Redirect>('post');

export const apiSwitchBrowserAccount = (id: string) =>
  request<Redirect>('put', id);

export const apiRemoveBrowserAccount = (id: string) =>
  request<Redirect>('delete', id);

export const apiLogOutBrowserAccounts = () => request<Redirect>('delete');
