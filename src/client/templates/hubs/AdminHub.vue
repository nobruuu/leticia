<template>
  <BvnContainer id="admin-hub">
    <BvnRow>
      <h1>Admin Hub</h1>
    </BvnRow>
    <BvnRow>
      <BvnCol>
        <BvnRow>
          <h2>Short Challenge Stages</h2>
        </BvnRow>
        <BvnRow>
          <BvnButtonGroup vertical :aria-label="null">
            <BvnButton @click="simulateLogin">Simulate Login</BvnButton>
            <BvnButton to="consent" target="_self" :role="null">Informed Consent</BvnButton>
            <BvnButton to="demographic" target="_self" :role="null">Demographic Questionnaire</BvnButton>
            <BvnButton to="typing" target="_self" :role="null">Typing Test (baseline)</BvnButton>
            <BvnButton to="instructions" target="_self" :role="null">General Instructions</BvnButton>
            <BvnButton to="tasks" target="_self" :role="null">Query Planning</BvnButton>
            <BvnButton to="exit-survey" target="_self" :role="null">Exit Survey</BvnButton>
            <BvnButton to="short-challenge" target="_self" :role="null">Short Challenge</BvnButton>
            <BvnButton to="consent" target="_self" :role="null">Full Short Challenge</BvnButton>
          </BvnButtonGroup>
        </BvnRow>
      </BvnCol>
      <BvnCol>
        <BvnRow>
          <h2>Extended Challenge Stages</h2>
        </BvnRow>
        <BvnRow>
          <BvnButtonGroup vertical :aria-label="null">
            <BvnButton @click="simulateLogin">Simulate Login</BvnButton>
            <BvnButton to="/extended-challenge/search" target="_self" :role="null">Search</BvnButton>
            <BvnButton to="extended-challenge" target="_self" :role="null">Extended Challenge</BvnButton>
            <BvnButton to="consent" target="_self" :role="null">Full Extended Challenge</BvnButton>
          </BvnButtonGroup>
        </BvnRow>
      </BvnCol>
    </BvnRow>
  </BvnContainer>
</template>

<script>
import { BButton as BvnButton, BButtonGroup as BvnButtonGroup } from 'bootstrap-vue-next/components/BButton';
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import ActionSender from '../../services/ActionSender';

export default {
  name: 'AdminHub',
  components: { BvnContainer, BvnRow, BvnCol, BvnButton, BvnButtonGroup },

  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    },
    currentUser() {
      return this.$store.state.auth.user;
    }
  },
  
  methods: {
    simulateLogin() {
      this.$store.dispatch('auth/simulatedLogin');
    } 
  }
}
</script>

<style scoped>
</style>