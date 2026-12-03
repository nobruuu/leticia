<template>
  <BvnContainer>
    <BvnRow>
      <h1>{{ $t("instructions.title") }}</h1>
    </BvnRow>
    <br>
    <BvnRow>
      <b-card :img-src="image" img-right>
        <b-card-text>
          {{ instructions }}
        </b-card-text>
      </b-card>
    </BvnRow>
    <br>
    <BvnRow>
      <BvnCol class="text-right">
        <b-button @click="nextStage" variant="success">{{ $t("instructions.continueButton") }}</b-button>
      </BvnCol>
    </BvnRow>
  </BvnContainer>
</template>

<script>
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import ActionSender from '../services/ActionSender';
import EventBus from '../modules/eventBus';

import Image from '../assets/image04.jpg';

export default {
  name: 'instructions',
  components: { BvnContainer, BvnRow, BvnCol },

  data() {
    return {
      instructions: '',
      image: Image
    }
  },

  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    }
  },

  mounted() {
    this.instructions = this.$store.getters.sessionFlow.instructions || "There's no instructions here";
  },

  methods: {
    nextStage() {
      EventBus.$emit('leticia-next-stage');
    }
  }
}
</script>

<style scoped>

</style>