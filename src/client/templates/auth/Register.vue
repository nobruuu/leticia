<template>
  <BvnContainer>
    <BvnRow>
      <BvnCol cols="8" offset="2">
        <BvnCard>
          <img
            id="profile-img"
            src="//ssl.gstatic.com/accounts/ui/avatar_2x.png"
            class="profile-img-card"
          />
          <div class="text-center">
            <h3>{{ $t("emailAuth.registerTitle") }}</h3>
          </div>
          <br>
          <BvnForm name="register-form" @submit.native.prevent="handleRegister">
            <div>
              <!-- Email -->
              <div id="register-email">
                <div>
                  <b>{{ $t("emailAuth.email") }}</b>
                  <span class="form-asterisk">*</span>
                </div>
                <div>
                  <BvnFormInput
                    id="input-email"
                    v-model="form.email"
                    type="email"
                    required>
                  </BvnFormInput>
                </div>
                <br>
              </div>
              <!-- Password -->
              <div id="register-password">
                <div>
                  <b>{{ $t("emailAuth.password") }}</b>
                  <span class="form-asterisk">*</span>
                </div>
                <div>
                  <BvnFormInput
                    id="input-password"
                    v-model="form.password"
                    type="password"
                    required>
                  </BvnFormInput>
                </div>
                <br>
              </div>
              <!-- Message -->
              <div id="register-message" class="text-center" v-if="!!message">
                {{ message }}
              </div>
              <!-- Submit -->
              <div class="form-group">
                <BvnButton class="btn-block" type="submit" variant="success">{{ $t("emailAuth.submitRegister") }}</BvnButton>
              </div>
            </div>
          </BvnForm>
        </BvnCard>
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
import { BForm as BvnForm } from 'bootstrap-vue-next/components/BForm';
import { BFormInput as BvnFormInput } from 'bootstrap-vue-next/components/BFormInput';
import Axios from 'axios';

import User from '../../models/User';

import * as Constants from '../../services/Constants';

export default {
  name: 'Register',
  components: {
    BvnContainer,
    BvnRow,
    BvnCol,
    BvnCard,
    BvnButton,
    BvnForm,
    BvnFormInput: {
      ...BvnFormInput,
      // Keep the Vue 3 model contract while the app runs in compat mode.
      compatConfig: { ...BvnFormInput.compatConfig, COMPONENT_V_MODEL: false }
    }
  },
  data() {
    return {
      user: new User('', '', ''),
      submitted: false,
      successful: false,
      message: '',
      form: {}
    };
  },
  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    }
  },
  created() {
    if (this.loggedIn) {
      this.$router.push('/user-hub');
    }
  },
  methods: {
    handleRegister() {
      console.log('Register user!', this.form.email, this.form.password);

      this.$store.dispatch('auth/register', this.form)
        .then((res) => {
          console.log('User Registered Successfully!');
          this.message = res.message;
          this.successful = true;
          this.$router.push('/');
        })
        .catch((err) => {
          console.error(err);
          this.message = err.message;
          this.successful = false;
        });
      
      /*
      this.message = '';
      this.submitted = true;
      this.$validator.validate().then(isValid => {
        if (isValid) {
          this.$store.dispatch('auth/register', this.user).then(
            data => {
              this.message = data.message;
              this.successful = true;
            },
            error => {
              this.message =
                (error.response && error.response.data) ||
                error.message ||
                error.toString();
              this.successful = false;
            }
          );
        }
      });
      */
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

.form-asterisk {
  font-weight: bold;
  color: #FF0000;
}

.help-block {
  margin-top: 0px;
  margin-bottom: 0px;
  font-size: small;
  color: #6c757d;
}
</style>