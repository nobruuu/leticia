<template>
  <BvnContainer>
    <BvnRow class="space-bottom">
      <BvnCol>
        <BvnCard :header="task.title" class="text-center">
          <BvnCardText>{{ task.description }}</BvnCardText>
        </BvnCard>
      </BvnCol>
    </BvnRow>
    <br>
    <BvnRow class="space-bottom">
      <BvnCol>
        <BvnForm id="query-writer" @submit.native="onSubmit" class="full-width">
          <BvnRow v-for="q in questions" :key="q.questionId" class="zero-margin">
            <BvnCol>
              <BvnRow v-if="q.type==='multiquery'" class="zero-margin">
                <BvnCol>
                  <multiquery :props="q"></multiquery>
                </BvnCol>
              </BvnRow>
            </BvnCol>
          </BvnRow>
          <br>
          <BvnRow class="zero-margin text-right">
            <BvnCol>
              <BvnButton type="submit" variant="success">{{ $t("queryPlanning.queryWriter.submitButton") }}</BvnButton>
            </BvnCol>
          </BvnRow>
        </BvnForm>
      </BvnCol>
    </BvnRow>
  </BvnContainer>
</template>

<script>
import { BForm as BvnForm } from 'bootstrap-vue-next/components/BForm';
import { BButton as BvnButton } from 'bootstrap-vue-next/components/BButton';
import { BCard as BvnCard, BCardText as BvnCardText } from 'bootstrap-vue-next/components/BCard';
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import Axios from 'axios';

import * as Constants from '../../services/Constants';
import { getVueArray, cleanArray } from '../../services/Utils';
import ActionSender from '../../services/ActionSender';
import EventBus from '../../modules/eventBus';

import LikertScale from '../formElements/LikertScale.vue';
import MultiQuery from '../formElements/MultiQuery.vue';
import Paragraph from '../formElements/Paragraph.vue';

export default {
  name: 'query-planning',

  components: {
    BvnForm,
    BvnButton,
    BvnCard,
    BvnCardText,
    BvnContainer,
    BvnRow,
    BvnCol,
    likertscale: LikertScale,
    multiquery: MultiQuery,
    paragraph: Paragraph
  },

  data() {
    return {
      task: {},
      questions: [],
      sender: new ActionSender('QueryPlanning')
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
    let taskId = this.$route.query.task;
    let formId = this.$route.query.form || 'query';

    let p1 = Axios.get(`${Constants.backendApiUrl}/tasks/${taskId}`);
    let p2 = Axios.get(`${Constants.backendApiUrl}/forms/fetch/${formId}`);

    Promise.all([p1, p2])
      .then((values) => { 
        this.task = values[0].data;
        this.questions = values[1].data.map(el => ({ ...el, keystrokeBuffer: [] }));
      })
      .catch((err) => {
        console.error(err);
        alert('An error ocurred while loading the task [Code 463]');
      });
  },

  methods: {
    onSubmit(evt) {
      evt.preventDefault();

      let taskId = this.$route.query.task;
      let formId = this.$route.query.form;
      let formAnswer = getVueArray(this.questions).map(el => { return { questionId: el.questionId, answer: cleanArray(el.answer) }});
      let keystrokeBuffer = getVueArray(this.questions).map(el => el.keystrokeBuffer).reduce((prev, curr) => prev.concat(curr));

      let response = {
        username: this.currentUser.username,
        taskId: taskId,
        formId: formId,
        clientTimestamp: Date.now(),
        answers: formAnswer
      }

      //console.log(response);
      //console.log('KSB!', keystrokeBuffer);

      let p1 = Axios.post(`${Constants.backendApiUrl}/answers`, response);
      let p2 = this.sender.sendKeystrokeBuffer(keystrokeBuffer);

      Promise.all([p1, p2])
        .then((res) => {
          // dgacitua: https://stackoverflow.com/a/57183854
          //this.$router.replace({ path: 'taskform', query: { task: this.$route.query.task, form: Constants.posttaskForm }});
          EventBus.$emit('leticia-next-challenge');
        })
        .catch((err) => {
          console.error(err);
          alert('An error ocurred while submitting the answers [Code 464]');
        });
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
</style>