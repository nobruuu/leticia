<template>
  <BvnContainer>
    <BvnRow>
      <BvnCol cols="8" offset="2">
        <BvnCard>
          <BvnRow align-h="center">
            <BvnCol>
              <div class="text-center">
                <b>{{ $t("oauth.title") }}</b>
              </div>
              <br>
              <div class="text-center">
                {{ $t("oauth.disclaimer") }}
              </div>
              <br>
            </BvnCol>
          </BvnRow>
          <BvnRow align-h="center">
            <BvnCol>
              <BvnRow>
                <BvnCol>
                  <BvnButton class="btn-block" variant="danger" @click="googleLogin" v-if="enableGoogleLogin">
                    <font-awesome-icon :icon="['fab', 'google']"></font-awesome-icon>
                    {{ $t("oauth.googleLogin") }}
                  </BvnButton>
                  <BvnButton class="btn-block" variant="primary" @click="facebookLogin" v-if="enableFacebookLogin">
                    <font-awesome-icon :icon="['fab', 'facebook']"></font-awesome-icon>
                    {{ $t("oauth.facebookLogin") }}
                  </BvnButton>
                </BvnCol>
              </BvnRow>
              <br>
              <BvnRow v-if="enableEmailLogin">
                <BvnCol>
                  <BvnButton class="btn-block" variant="info" to="register" target="_self" :role="null">
                    <font-awesome-icon :icon="['fas', 'envelope']"></font-awesome-icon>
                    {{ $t("oauth.register") }}
                  </BvnButton>
                </BvnCol>
                <BvnCol>
                  <BvnButton class="btn-block" variant="info" to="login" target="_self" :role="null">
                    <font-awesome-icon :icon="['fas', 'sign-in-alt']"></font-awesome-icon>
                    {{ $t("oauth.login") }}
                  </BvnButton>
                </BvnCol>
              </BvnRow>
            </BvnCol>
          </BvnRow>
        </BvnCard>
        <BvnRow class="text-center">
          <BvnCol>
            <BvnButton variant="link" to="/" target="_self" :role="null">
              {{ $t("oauth.backButton") }}
            </BvnButton>
          </BvnCol>
        </BvnRow>
      </BvnCol>
    </BvnRow>
  </BvnContainer>
</template>

<script>
import { BButton as BvnButton } from 'bootstrap-vue-next/components/BButton';
import { BCard as BvnCard } from 'bootstrap-vue-next/components/BCard';
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import Axios from 'axios';

import User from '../../models/User';

import * as Constants from '../../services/Constants';
import ActionSender from '../../services/ActionSender';

export default {
  name: 'OAuth',
  components: { BvnContainer, BvnRow, BvnCol, BvnCard, BvnButton },
  data() {
    return {
      user: new User('', '', ''),
      submitted: false,
      successful: false,
      message: '',
      enableGoogleLogin: Constants.enableGoogleLogin,
      enableFacebookLogin: Constants.enableFacebookLogin,
      enableEmailLogin: Constants.enableEmailLogin
    };
  },

  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    }
  },

  mounted() {
    if (this.loggedIn) {
      this.$router.replace('/user-hub');
      /*
      if (this.acceptedConsent) {
        this.$router.replace('/user-hub');
      }
      else {
        this.$router.replace('consent');
      }
      */
    }
  },

  methods: {
    googleLogin() {
      window.location.href = `${Constants.backendApiUrl}/auth/google`;
    },
    facebookLogin() {
      window.location.href = `${Constants.backendApiUrl}/auth/facebook`;
    },
    emailLogin() {
      console.log('email login');
    },
    emailRegister() {
      console.log('email register');
    }
  }
};
</script>

<style scoped>
label {
  display: block;
  margin-top: 10px;
}

.card-container.card {
  max-width: 350px !important;
  padding: 40px 40px;
}

.card {
  background-color: #f7f7f7;
  padding: 20px 25px 30px;
  margin: 0 auto 25px;
  margin-top: 50px;
  -moz-border-radius: 2px;
  -webkit-border-radius: 2px;
  border-radius: 2px;
  -moz-box-shadow: 0px 2px 2px rgba(0, 0, 0, 0.3);
  -webkit-box-shadow: 0px 2px 2px rgba(0, 0, 0, 0.3);
  box-shadow: 0px 2px 2px rgba(0, 0, 0, 0.3);
}

.profile-img-card {
  width: 96px;
  height: 96px;
  margin: 0 auto 10px;
  display: block;
  -moz-border-radius: 50%;
  -webkit-border-radius: 50%;
  border-radius: 50%;
}

.zero-margin {
  margin: 0px 0px 0px 0px;
}
</style>