<template>
  <BvnContainer>
    <div>
      <BvnRow>
        <h2>{{ $t("taskLoadIndex.title") }}</h2>
      </BvnRow>
      <BvnRow>
        <div>{{ $t("taskLoadIndex.instructions") }}</div>
      </BvnRow>
    </div>
    <br>
    <div>
      <BvnRow>
        <BvnForm id="nasa-tlx" @submit.native="onSubmit">
          <!-- Questions -->
          <BvnRow v-for="q in questions" :key="q.questionId"  class="zero-margin">
            <BvnCol>
              <BvnRow v-if="q.type==='input'" :id="q.questionId" class="zero-margin">
                <inputquestion :props="q"></inputquestion>
              </BvnRow>
              <BvnRow v-if="q.type==='likert'" :id="q.questionId" class="zero-margin">
                <likertscale :props="q"></likertscale>
              </BvnRow>
              <BvnRow v-if="q.type==='anonlikert'" :id="q.questionId" class="zero-margin">
                <anonlikert :props="q"></anonlikert>
              </BvnRow>
              <BvnRow v-if="q.type==='paragraph'" :id="q.questionId" class="zero-margin">
                <paragraph :props="q"></paragraph>
              </BvnRow>
              <BvnRow v-if="q.type==='multiquery'" :id="q.questionId" class="zero-margin">
                <multiquery :props="q"></multiquery>
              </BvnRow>
              <br>
            </BvnCol>
          </BvnRow>
          <!-- Submit -->
          <BvnRow>
            <BvnCol class="text-right">
              <BvnButton type="submit" variant="success">{{ $t("taskLoadIndex.submitButtton") }}</BvnButton>
            </BvnCol>
          </BvnRow>
        </BvnForm>
      </BvnRow>
    </div>
    <!--
    <hr>
    <pre>{{ form }}</pre>
    -->
  </BvnContainer>
</template>

<script>
import { BForm as BvnForm } from 'bootstrap-vue-next/components/BForm';
import { BButton as BvnButton } from 'bootstrap-vue-next/components/BButton';
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import Axios from 'axios';

import * as Constants from '../../services/Constants';
import { getVueArray, deepCopy } from '../../services/Utils';
import ActionSender from '../../services/ActionSender';
import EventBus from '../../modules/eventBus';

import LikertScale from '../formElements/LikertScale.vue';
import AnonLikert from '../formElements/AnonLikert.vue';
import MultiQuery from '../formElements/MultiQuery.vue';
import Input from '../formElements/Input.vue';
import Paragraph from '../formElements/Paragraph.vue';

export default {
  name: 'nasa-tlx',

  components: {
    BvnForm,
    BvnButton,
    BvnContainer,
    BvnRow,
    BvnCol,
    likertscale: LikertScale,
    multiquery: MultiQuery,
    inputquestion: Input,
    paragraph: Paragraph,
    anonlikert: AnonLikert
  },

  data() {
    return {
      formId: this.$route.query.form || 'nasatlx',
      form: {},
      questions: []
    }
  },

  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    },
    currentUser() {
      return this.$store.state.auth.user;
    }
  },

  mounted() {
    Axios.get(`${Constants.backendApiUrl}/forms/fetch/${this.formId}`)
      .then((res) => {
        this.questions = res.data;
        console.log('NASA-TLX Questions Loaded!', this.questions);
      })
      .catch((err) => {
        console.error(err);
        alert('An error ocurred while loading the questions [Code 473]');
      });
  },

  methods: {
    onSubmit(evt) {
      evt.preventDefault();

      if (this.loggedIn) {
        let answers = getVueArray(this.questions).map(el => { return { questionId: el.questionId, answer: el.answer }});
        let partialScore = answers.map(el => (el.answer - 1) * 5);
        let finalScore = partialScore.reduce((a, b) => a + b, 0) / partialScore.length;

        let response = {
          username: this.currentUser.username,
          taskId: deepCopy(this.$route.query.task || 'no-task'),
          formId: deepCopy(this.$route.query.form || this.formId),
          clientTimestamp: Date.now(),
          answers: answers,
          score: finalScore
        }

        console.log('Form Answer', response);

        Axios.post(`${Constants.backendApiUrl}/answers`, response)
          .then((res) => {
            EventBus.$emit('leticia-next-challenge');
          })
          .catch((err) => {
            console.error(err);
            alert('An error ocurred while submitting the answers [Code 474]');
          });
      }
    }
  }
}
</script>

<style scoped>
.space-bottom {
  margin-bottom: 10px;
}

.zero-margin {
  margin: 0px 0px 0px 0px;
}

.full-width {
  max-width: 100%;
}
</style>