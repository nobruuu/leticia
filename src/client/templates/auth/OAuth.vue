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
                  <b-button block variant="danger" @click="googleLogin" v-if="enableGoogleLogin">
                    <font-awesome-icon :icon="['fab', 'google']"></font-awesome-icon>
                    {{ $t("oauth.googleLogin") }}
                  </b-button>
                  <b-button block variant="primary" @click="facebookLogin" v-if="enableFacebookLogin">
                    <font-awesome-icon :icon="['fab', 'facebook']"></font-awesome-icon>
                    {{ $t("oauth.facebookLogin") }}
                  </b-button>
                </BvnCol>
              </BvnRow>
              <br>
              <BvnRow v-if="enableEmailLogin">
                <BvnCol>
                  <b-button block variant="info" to="register">
                    <font-awesome-icon :icon="['fas', 'envelope']"></font-awesome-icon>
                    {{ $t("oauth.register") }}
                  </b-button>
                </BvnCol>
                <BvnCol>
                  <b-button block variant="info" to="login">
                    <font-awesome-icon :icon="['fas', 'sign-in-alt']"></font-awesome-icon>
                    {{ $t("oauth.login") }}
                  </b-button>
                </BvnCol>
              </BvnRow>
            </BvnCol>
          </BvnRow>
        </BvnCard>
        <BvnRow class="text-center">
          <BvnCol>
            <b-button variant="link" to="/">
              {{ $t("oauth.backButton") }}
            </b-button>
          </BvnCol>
        </BvnRow>
      </BvnCol>
    </BvnRow>
  </BvnContainer>
</template>

<script>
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
  components: { BvnContainer, BvnRow, BvnCol, BvnCard },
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