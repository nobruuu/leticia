<template>
  <BvnContainer>
    <BvnRow>
      <BvnCol>
        <div>
          <h1>{{ $t("informedConsent.title") }}</h1>
        </div>
        <div>
          {{ $t("informedConsent.instructions1") }}
        </div>
      </BvnCol>
    </BvnRow>
    <br>
    <BvnRow>
      <div class="embed-responsive embed-responsive-16by9">
        <iframe class="embed-responsive-item" :src="consentDocument"></iframe>
      </div>
    </BvnRow>
    <br>
    <BvnRow>
      <BvnCol>
        <div>
          {{ $t("informedConsent.instructions2") }}
        </div>
        <br>
        <BvnForm id="exit-survey" @submit.native="acceptConsent">
          <!-- Questions -->
          <BvnRow>
            <BvnCol>
              <!-- Name -->
              <div class="zero-margin">
                <div>
                  <b>{{ $t("informedConsent.fullName") }}</b>
                  <span class="form-asterisk">*</span>
                </div>
                <div>
                  <BvnFormInput
                    v-model="form.name"
                    :name="`consent-name`"
                    required>
                  </BvnFormInput>
                </div>
                <br>
              </div>
              <!-- Email -->
              <div class="zero-margin">
                <div>
                  <b>{{ $t("informedConsent.email") }}</b>
                  <span class="form-asterisk">*</span>
                </div>
                <div>
                  <BvnFormInput
                    v-model="form.email"
                    type="email"
                    :name="`consent-email`"
                    required>
                  </BvnFormInput>
                </div>
                <br>
              </div>
              <!-- Acepto -->
              <div class="zero-margin">
                <b-form-checkbox
                  id="checkbox-accept"
                  name="checkbox-accept"
                  v-model="form.accept"
                  required
                  :value="true"
                  :unchecked-value="false"
                >
                  <b>{{ $t("informedConsent.acceptance") }}</b>
                  <span class="form-asterisk">*</span>
                </b-form-checkbox>
              </div>
            </BvnCol>
          </BvnRow>
          <br>
          <!-- Buttons -->
          <BvnRow>
            <BvnCol cols="4" offset="2" class="text-center">
              <BvnButton class="btn-block" to="/" variant="link" target="_self" :role="null">{{ $t("informedConsent.backButton") }}</BvnButton>
            </BvnCol>
            <BvnCol cols="4" class="text-center">
              <BvnButton class="btn-block" type="submit" variant="success">{{ $t("informedConsent.continueButton") }}</BvnButton>
            </BvnCol>
          </BvnRow>
        </BvnForm>
      </BvnCol>
    </BvnRow>
    <br>
    <!--
    <hr>
    <pre>{{ form }}</pre>
    -->
  </BvnContainer>
</template>

<script>
import { BFormInput as BvnFormInput } from 'bootstrap-vue-next/components/BFormInput';
import { BForm as BvnForm } from 'bootstrap-vue-next/components/BForm';
import { BButton as BvnButton } from 'bootstrap-vue-next/components/BButton';
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import Axios from 'axios';

import * as Constants from '../services/Constants';
import EventBus from '../modules/eventBus';

import ConsentDocument from '../assets/consent.pdf';

const API_URL = `${Constants.backendApiUrl}`;

export default {
  name: 'informed-consent',
  components: {
    BvnContainer,
    BvnRow,
    BvnCol,
    BvnButton,
    BvnForm,
    BvnFormInput: {
      ...BvnFormInput,
      compatConfig: { ...BvnFormInput.compatConfig, COMPONENT_V_MODEL: false }
    }
  },

  data() {
    return {
      form: {},
      error: {},
      consentDocument: ConsentDocument
    }
  },

  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    },
    currentUser() {
      return this.$store.state.auth.user;
    },
  },

  methods: {
    acceptConsent(evt) {
      evt.preventDefault();

      if (this.loggedIn) {
        let message = {
          name: this.form.name || '',
          email: this.form.email || '',
          username: this.currentUser.username,
          dateOfAcceptance: new Date(),
          clientTimestamp: Date.now()
        };

        Axios.post(API_URL + '/consent', message)
          .then((res) => {
            // dgacitua: https://stackoverflow.com/a/57183854
            // this.$router.replace({ path: 'demographic' });

            this.$store.commit({ type: 'setAcceptedConsent', state: true });
            EventBus.$emit('leticia-next-stage');
          })
          .catch((err) => {
            console.error('ConsentError', err);
            alert('An error ocurred while submitting the Informed Consent [Code 461]');
          });
      }
    }
  }
}
</script>

<style scoped>
.form-asterisk {
  font-weight: bold;
  color: #FF0000;
}

.input-box {
  max-width: 90%;
}

.text-center {
  text-align: center;
}

.text-left {
  text-align: left;
}

.text-right {
  text-align: right;
}

.zero-margin {
  margin: 0px 0px 0px 0px;
}
</style>
