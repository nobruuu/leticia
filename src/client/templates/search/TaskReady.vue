<template>
  <BvnContainer>
    <BvnRow>
      <b-card :img-src="image" img-right>
        <b-card-text>{{ $t("search.taskReady.instructions") }}</b-card-text>
      </b-card>
    </BvnRow>
    <br>
    <BvnRow>
      <BvnCol class="text-right zero-margin">
        <b-button type="button" variant="success" @click="nextStage">{{ $t("search.taskReady.nextStageButton") }}</b-button>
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
import EventBus from '../../modules/eventBus';

import Image from '../../assets/image03.jpg';

export default {
  components: { BvnContainer, BvnRow, BvnCol },
  data() {
    return {
      image: Image
    }
  },

  methods: {
    nextStage(evt) {
      evt.preventDefault();
      
      this.resetBookmarks();
      EventBus.$emit('leticia-next-challenge');
    },
    resetBookmarks() {
      this.$store.commit({ type: 'setBookmarks', list: [] });
    }
  }
}
</script>

<style scoped>

</style>