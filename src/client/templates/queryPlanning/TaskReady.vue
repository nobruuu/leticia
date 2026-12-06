<template>
  <BvnContainer>
    <BvnRow>
      <BvnCard :img-src="image" img-placement="end" :img-attrs="{ class: 'card-img-right' }">
        <BvnCardText>{{ $t("queryPlanning.taskReady.instructions") }}</BvnCardText>
      </BvnCard>
    </BvnRow>
    <br>
    <BvnRow>
      <BvnCol class="text-right zero-margin">
        <b-button type="button" variant="success" @click="nextStage">{{ $t("queryPlanning.taskReady.nextStageButton") }}</b-button>
      </BvnCol>
    </BvnRow>
  </BvnContainer>
</template>

<script>
import { BCard as BvnCard, BCardText as BvnCardText } from 'bootstrap-vue-next/components/BCard';
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import EventBus from '../../modules/eventBus';

import Image from '../../assets/image03.jpg';

export default {
  components: { BvnContainer, BvnRow, BvnCol, BvnCard, BvnCardText },
  data() {
    return {
      image: Image
    }
  },

  methods: {
    nextStage(evt) {
      evt.preventDefault();
      EventBus.$emit('leticia-next-challenge');
    }
  }
}
</script>

<style scoped>

</style>