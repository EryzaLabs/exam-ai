package com.examai.app

import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Native Google Play Install Referrer bridge using official com.android.installreferrer:installreferrer.
 */
class InstallReferrerModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "InstallReferrer"

  @ReactMethod
  fun getReferrerDetails(promise: Promise) {
    try {
      val client = InstallReferrerClient.newBuilder(reactContext).build()
      client.startConnection(object : InstallReferrerStateListener {
        override fun onInstallReferrerSetupFinished(responseCode: Int) {
          try {
            if (responseCode == InstallReferrerClient.InstallReferrerResponse.OK) {
              val details = client.installReferrer
              val map = Arguments.createMap().apply {
                putString("installReferrer", details.installReferrer ?: "")
                putDouble("referrerClickTimestampSeconds", details.referrerClickTimestampSeconds.toDouble())
                putDouble("installBeginTimestampSeconds", details.installBeginTimestampSeconds.toDouble())
              }
              client.endConnection()
              promise.resolve(map)
            } else {
              client.endConnection()
              promise.reject("REFERRER_RESPONSE_ERROR", "InstallReferrer response code: $responseCode")
            }
          } catch (e: Exception) {
            try { client.endConnection() } catch (_: Exception) {}
            promise.reject("REFERRER_READ_FAILED", e.message, e)
          }
        }

        override fun onInstallReferrerServiceDisconnected() {
          // Safe no-op; caller retries on next launch if unrecorded
        }
      })
    } catch (e: Exception) {
      promise.reject("REFERRER_INIT_FAILED", e.message, e)
    }
  }
}
