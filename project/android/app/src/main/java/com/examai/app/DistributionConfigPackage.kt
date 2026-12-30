package com.examai.app

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class DistributionConfigPackage : ReactPackage {
  @Deprecated("Deprecated in React Native")
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(
      DistributionConfigModule(reactContext),
      PlayUpdatesModule(reactContext),
      PlayReviewModule(reactContext),
      InstallReferrerModule(reactContext),
      PlayIntegrityModule(reactContext),
    )

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
