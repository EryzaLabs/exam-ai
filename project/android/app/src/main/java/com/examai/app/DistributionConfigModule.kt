package com.examai.app

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule

/**
 * Exposes immutable native Gradle BuildConfig distribution flags to React Native.
 * These values are compiled into the APK/AAB and CANNOT be altered by JS, OTA updates,
 * AsyncStorage, or remote configuration.
 */
class DistributionConfigModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "DistributionConfig"

  override fun getConstants(): Map<String, Any> = mapOf(
    "distributionMode" to BuildConfig.DISTRIBUTION_MODE,
    "allowInAppCheckout" to BuildConfig.ALLOW_IN_APP_CHECKOUT,
    "otaChannel" to BuildConfig.OTA_CHANNEL,
    "versionCode" to BuildConfig.VERSION_CODE,
    "versionName" to BuildConfig.VERSION_NAME
  )
}
