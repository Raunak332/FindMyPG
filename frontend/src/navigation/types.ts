import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Welcome: undefined;
  PhoneEntry: { intent: 'SIGNUP' | 'LOGIN'; phone?: string };
  OtpVerify: { intent: 'SIGNUP' | 'LOGIN'; phone: string };
};

export type ProfileStackParamList = {
  ProfileSetup: undefined;
};

export type BrowseStackParamList = {
  BrowseList: undefined;
  PgDetail: { pgId: string };
  ImageGallery: { images: { url: string; mediaId: string }[]; initialIndex: number };
};

export type SearchStackParamList = {
  SearchHome:
    | {
        cityId?: number;
        availability?: 'AVAILABLE';
        /** Opens the filter sheet on arrival (e.g. from the home search bar). */
        openFilters?: boolean;
        /** Changes on every navigation so the screen re-applies params. */
        requestId?: number;
      }
    | undefined;
  PgDetail: { pgId: string };
  ImageGallery: { images: { url: string; mediaId: string }[]; initialIndex: number };
};

export type AccountStackParamList = {
  AccountHome: undefined;
  EditProfile: undefined;
  Sessions: undefined;
};

export type MainTabParamList = {
  BrowseTab: NavigatorScreenParams<BrowseStackParamList>;
  SearchTab: NavigatorScreenParams<SearchStackParamList>;
  AccountTab: NavigatorScreenParams<AccountStackParamList>;
};

export type RootStackParamList = {
  Splash: undefined;
  BiometricLock: undefined;
  Auth: NavigatorScreenParams<AuthStackParamList>;
  ProfileSetup: NavigatorScreenParams<ProfileStackParamList>;
  Main: NavigatorScreenParams<MainTabParamList>;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
