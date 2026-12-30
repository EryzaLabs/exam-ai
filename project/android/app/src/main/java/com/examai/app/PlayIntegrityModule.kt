package com.examai.app

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.play.core.integrity.IntegrityManagerFactory
import com.google.android.play.core.integrity.IntegrityTokenRequest

/**
 * Native Google Play Integrity bridge using official com.google.android.play:integrity.
 */
class PlayIntegrityModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "PlayIntegrity"

  @ReactMethod
  fun requestIntegrityToken(nonce: String, cloudProjectNumber: Double, promise: Promise) {
    try {
      val manager = IntegrityManagerFactory.create(reactContext)
      val builder = IntegrityTokenRequest.builder().setNonce(nonce)
      if (cloudProjectNumber > 0) {
        builder.setCloudProjectNumber(cloudProjectNumber.toLong())
      }
      manager.requestIntegrityToken(builder.build())
        .addOnSuccessListener { resp ->
          promise.resolve(resp.token())
        }
        .addOnFailureListener { e ->
          promise.reject("PLAY_INTEGRITY_FAILED", e.message, e)
        }
    } catch (e: Exception) {
      promise.reject("PLAY_INTEGRITY_INIT_FAILED", e.message, e)
    }
  }
}
