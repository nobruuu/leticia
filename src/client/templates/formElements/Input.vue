<template>
  <div class="zero-margin">
    <div>
      <b>{{ props.title }}</b>
      <span v-if="props.required" class="form-asterisk">*</span>
    </div>
    <div v-if="props.hint" class="help-block">
      {{ props.hint }}
    </div>
    <div>
      <BvnFormInput
        v-model="props.answer"
        :required="props.required"
        :id="`input-${props.questionId}`"
        :name="`input-${props.questionId}`"
        @focus="focus"
        @blur="blur"
        class="input-box">
      </BvnFormInput>
    </div>
    <br>
  </div>
</template>

<script>
import { BFormInput as BvnFormInput } from 'bootstrap-vue-next/components/BFormInput';
import ActionSender from '../../services/ActionSender';
import ActionHandler from '../../trackers/ActionHandler';
import KeystrokeHandler from '../../trackers/KeystrokeHandler';

export default {
  name: 'input',
  components: {
    BvnFormInput: {
      ...BvnFormInput,
      compatConfig: { ...BvnFormInput.compatConfig, COMPONENT_V_MODEL: false, INSTANCE_LISTENERS: false }
    }
  },

  props: [
    'props'
  ],

  data() {
    return {
      ksHandler: new KeystrokeHandler('FormElement'),
      actionHandler: new ActionHandler('FormElement'),
      sender: new ActionSender('FormElement')
    }
  },

  methods: {
    focus(evt) {
      let act = this.actionHandler.focus(evt);

      this.sender.sendGenericAction(act)
        .then(res => console.log(res.data))
        .catch(err => console.error(err));
    },
    blur(evt) {
      let act = this.actionHandler.blur(evt);

      this.sender.sendGenericAction(act)
        .then(res => console.log(res.data))
        .catch(err => console.error(err));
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