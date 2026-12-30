import { Platform } from 'react-native';

const WEB_CLIENT_ID =
  '553691834402-qbns81rf3qo1tm99skd5ic6r97a0nc65.apps.googleusercontent.com';

let configured = false;

export async function signInWithGoogleNative(): Promise<
  { idToken: string; cancelled: false } | { idToken: null; cancelled: true }
> {
  if (Platform.OS !== 'android') {
    throw new Error('Native Google Sign-In is only configured for Android.');
  }

  // Lazy-require so web bundles never touch the native module
  const {
    GoogleSignin,
    statusCodes,
    isErrorWithCode,
    isSuccessResponse,
    isCancelledResponse,
  } = require('@react-native-google-signin/google-signin');

  if (!configured) {
    GoogleSignin.configure({
      webClientId: WEB_CLIENT_ID,
      offlineAccess: false,
    });
    configured = true;
  }

  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  try {
    const response = await GoogleSignin.signIn();

    if (isCancelledResponse?.(response) || response?.type === 'cancelled') {
      return { idToken: null, cancelled: true };
    }

    const idToken =
      (isSuccessResponse?.(response) ? response?.data?.idToken : null) ||
      response?.data?.idToken ||
      response?.idToken;

    if (!idToken) {
      throw new Error('Google Sign-In did not return an ID token. Please try again.');
    }

    return { idToken, cancelled: false };
  } catch (err: any) {
    if (isErrorWithCode?.(err) && err.code === statusCodes?.SIGN_IN_CANCELLED) {
      return { idToken: null, cancelled: true };
    }
    throw err;
  }
}
