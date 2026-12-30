package com.hrj2008.snapgram;

import android.net.Uri;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

@CapacitorPlugin(name = "SnapgramAndroid")
public class SnapgramAndroidPlugin extends Plugin {
    // Public audience of the ID token, matching Supabase's Google provider.
    private static final String WEB_CLIENT_ID =
        "579571943437-fe1qlkjariqiejamu4cr6sjiro8fh37g.apps.googleusercontent.com";

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        // Only the packaged app may navigate. Never delegate links to ACTION_VIEW.
        Uri local = Uri.parse(getBridge().getAppUrl());
        return !local.getScheme().equals(url.getScheme()) ||
               !local.getEncodedAuthority().equals(url.getEncodedAuthority());
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        String nonce = call.getString("nonce");
        if (nonce == null || !nonce.matches("[a-f0-9]{64}")) {
            call.reject("Missing sign-in challenge");
            return;
        }
        var activity = getActivity();
        activity.runOnUiThread(() -> {
            try {
                var option = new GetSignInWithGoogleOption.Builder(WEB_CLIENT_ID)
                    .setNonce(nonce).build();
                var request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
                CredentialManager.create(activity).getCredentialAsync(
                    activity, request, null, ContextCompat.getMainExecutor(activity),
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override
                        public void onResult(GetCredentialResponse result) {
                            Credential credential = result.getCredential();
                            if (!(credential instanceof CustomCredential) ||
                                !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                call.reject("Unexpected sign-in credential");
                                return;
                            }
                            try {
                                var google = GoogleIdTokenCredential.createFrom(credential.getData());
                                JSObject response = new JSObject();
                                response.put("token", google.getIdToken());
                                call.resolve(response);
                            } catch (Exception invalidToken) {
                                call.reject("Invalid sign-in response");
                            }
                        }

                        @Override
                        public void onError(GetCredentialException error) {
                            if (error instanceof GetCredentialCancellationException) {
                                call.reject("Cancelled", "CANCELLED");
                            } else {
                                call.reject("Google sign-in unavailable");
                            }
                        }
                    });
            } catch (RuntimeException unavailable) {
                call.reject("Google sign-in unavailable");
            }
        });
    }
}
