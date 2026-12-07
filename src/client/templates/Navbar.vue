<template>
  <div>
    <BvnNavbar variant="dark" :container="false" class="navbar-dark d-flex justify-content-between align-items-center">
      <BvnNavbarNav>
        <router-link to="/">
          <BvnNavbarBrand tag="h1" class="mb-0">LETICIA <sub>v1.0</sub></BvnNavbarBrand>
        </router-link>
        <BvnNavText class="navbar-button" v-if="showBookmarkButtons">
          <BvnButton variant="secondary" @click="goBack">
            <font-awesome-icon :icon="['fas', 'arrow-left']"></font-awesome-icon>
            {{ $t("navbar.backButton") }}
          </BvnButton>
        </BvnNavText>
        <BvnNavText class="navbar-button" v-if="showCurrentTask">
          <BvnButton variant="info" @click="showTaskModal">
            <font-awesome-icon :icon="['fas', 'tasks']"></font-awesome-icon>
            {{ $t("navbar.currentTask") }}
          </BvnButton>
        </BvnNavText>
      </BvnNavbarNav>

      <BvnNavbarNav v-if="currentTimer">
        <BvnNavText class="navbar-text">
          <b>{{ currentTimer }}</b>
        </BvnNavText>
      </BvnNavbarNav>

      <BvnNavbarNav v-if="currentUser">
        <BvnNavText class="navbar-button" v-if="showBookmarkButtons">
          <BvnButton variant="primary" v-if="showBookmarkDocument" @click="bookmark">
            <font-awesome-icon :icon="['fas', 'bookmark']"></font-awesome-icon>
            {{ $t("navbar.bookmark") }}
          </BvnButton>
          <BvnButton variant="primary" v-else @click="unbookmark">
            <font-awesome-icon :icon="['fas', 'file']"></font-awesome-icon>
            {{ $t("navbar.unbookmark") }}
          </BvnButton>
        </BvnNavText>
        <BvnNavText class="navbar-button" v-if="showEndSearch">
          <BvnButton variant="success" @click="endSearch">
            <font-awesome-icon :icon="['fas', 'check']"></font-awesome-icon>
            {{ $t("navbar.finishSearch") }}
          </BvnButton>
        </BvnNavText>
        <BvnNavItem target="_self">
          <font-awesome-icon :icon="['fas', 'user']"></font-awesome-icon>
        </BvnNavItem>
        <BvnNavText to="/profile" class="navbar-text">
          {{ currentUser.email || currentUser.username }}
        </BvnNavText>
        <BvnNavItem target="_self" @click.prevent="logout">
          <font-awesome-icon icon="sign-out-alt"></font-awesome-icon>
        </BvnNavItem>
      </BvnNavbarNav>
    </BvnNavbar>

    <!-- Keep the Bootstrap 4 modal offset and scrolling without its modal-open body class. -->
    <BvnModal
      id="current-task"
      ref="current-task"
      size="lg"
      :title="$t('navbar.currentTask')"
      aria-modal="true"
      style="top: 56px; overflow-y: auto"
      no-header-close
      ok-only
    >
      <BvnCard :header="currentTaskObj.title" class="text-center">
        <BvnCardText>{{ currentTaskObj.description }}</BvnCardText>
      </BvnCard>
    </BvnModal>
  </div>
</template>

<script>
import { BButton as BvnButton } from 'bootstrap-vue-next/components/BButton';
import { BCard as BvnCard, BCardText as BvnCardText } from 'bootstrap-vue-next/components/BCard';
import { BModal as BvnModal } from 'bootstrap-vue-next/components/BModal';
import { BNavItem as BvnNavItem, BNavText as BvnNavText } from 'bootstrap-vue-next/components/BNav';
import {
  BNavbar as BvnNavbar,
  BNavbarBrand as BvnNavbarBrand,
  BNavbarNav as BvnNavbarNav
} from 'bootstrap-vue-next/components/BNavbar';
import ActionSender from '../services/ActionSender';
import BookmarkService from '../services/Bookmark';
import EventBus from '../modules/eventBus';
import { stopChallengeCoordinator } from '../modules/challengeCoordinator';

import Timer from '../services/Timer';
import { toHHMMSS } from '../services/Utils';

export default {
  name: 'navbar',
  components: {
    BvnCard,
    BvnCardText,
    BvnButton,
    BvnNavItem,
    BvnNavText,
    BvnNavbar,
    BvnNavbarBrand,
    BvnNavbarNav,
    BvnModal: {
      ...BvnModal,
      compatConfig: { ...BvnModal.compatConfig, INSTANCE_ATTRS_CLASS_STYLE: false }
    }
  },

  data() {
    return {
      timer: null,
      showEndSearch: false,
      showBookmarkButtons: false,
      showCurrentTask: false,
      currentDocument: null,
      bmService: new BookmarkService(),
      sender: new ActionSender('Bookmark')
    }
  },

  computed: {
    currentUser() {
      return this.$store.state.auth.user;
    },
    currentTaskObj() {
      return this.currentUser && this.$store.getters.currentTask ? this.$store.getters.currentTask : {};
    },
    bookmarks() {
      return this.currentUser && this.$store.getters.bookmarks ? this.$store.getters.bookmarks : [];
    },
    showAdminBoard() {
      if (this.currentUser && this.currentUser.roles) {
        return this.currentUser.roles.includes('ROLE_ADMIN');
      }
      else {
        return false;
      }
    },
    currentTimer() {
      if (Number.isInteger(this.$store.state.timerTime) && this.$store.state.timerTime >= 0) {
        return toHHMMSS(this.$store.state.timerTime);
      }
      else {
        return null;
      }
    },
    currentTask() {
      let nextStage = (!!this.$store.getters.stages && this.$store.getters.stageIndex != null) ? this.$store.getters.stages[this.$store.getters.stageIndex] : null;
      let stageName = nextStage ? nextStage.query.task : '';
      return stageName;
    },
    showBookmarkDocument() {
      let docId = this.currentDocument ? this.currentDocument.docId_s : null;
      return this.bmService.fetchBookmarkStatus(this.bookmarks, docId);
    },
    bookmarkCount() {
      return this.bmService.fetchBookmarkCount(this.bookmarks);
    }
  },

  created() {
    EventBus.$on('leticia-timer-create', (data) => {
      if (this.timer) this.timer.stop();
      this.timer = new Timer(data.totalTime);
      this.timer.start();
    });

    EventBus.$on('leticia-timer-stop', () => {
      if (this.timer) {
        this.timer.stop();
        this.timer = null;
      }
    });

    EventBus.$on('leticia-timer-pause', () => {
      if (this.timer) {
        this.timer.pause();
      }
    });

    EventBus.$on('leticia-timer-resume', () => {
      if (this.timer) {
        this.timer.resume();
      }
    });

    EventBus.$on('leticia-bookmark-button-status', (data) => {
      this.showBookmarkButtons = data.status;
      this.currentDocument = data.doc;
    });

    EventBus.$on('leticia-current-task', (data) => {
      this.showCurrentTask = data.currentTask;
    });
  },

  methods: {
    async logout() {
      await stopChallengeCoordinator();
      EventBus.$emit('leticia-timer-stop');

      const sender = new ActionSender('UserLog');
      sender.userLog(false);

      this.$store.dispatch('auth/logout');
      //this.$store.dispatch('eraseAll');
      this.$router.replace('/');
    },
    setSearchTaskReady(status) {
      this.showEndSearch = status;
    },
    bookmark(evt) {
      let bmDoc = {
        username: this.currentUser.username,
        action: 'Bookmark',
        task: this.currentTask,
        docId: this.currentDocument.docId_s,
        url: this.$router.currentRoute.value.fullPath,
        clientTimestamp: Date.now()
      };

      this.bmService.bookmark(bmDoc);
      this.showEndSearch = this.bmService.fetchMinBookmarks(this.bookmarks);

      this.sender.sendBookmark(bmDoc)
        .then((res) => {})
        .catch((err) => {
          console.error(err);
          alert('An error ocurred while bookmarking the document [Code 475]');
        });
    },
    unbookmark(evt) {
      let bmDoc = {
        username: this.currentUser.username,
        action: 'Unbookmark',
        task: this.currentTask,
        docId: this.currentDocument.docId_s,
        url: this.$router.currentRoute.value.fullPath,
        clientTimestamp: Date.now()
      };

      this.bmService.unbookmark(bmDoc);
      this.showEndSearch = this.bmService.fetchMinBookmarks(this.bookmarks);
      
      this.sender.sendBookmark(bmDoc)
        .then((res) => {})
        .catch((err) => {
          console.error(err);
          alert('An error ocurred while unbookmarking the document [Code 476]');
        });
    },
    goBack(evt) {
      this.$router.go(-1);
    },
    endSearch(evt) {
      let message = {
        type: 'FinishSearchStage',
        source: 'Search',
        username: this.currentUser.username,
        details: {
          task: this.currentTask
        }
      };

      this.sender.sendGenericAction(message)
        .then(res => {
          console.log(res.data);
          this.setSearchTaskReady(false);
          this.bmService.resetBookmarkList();
          EventBus.$emit('leticia-next-challenge');
        })
        .catch(err => {
          console.error(err);
          alert('An error ocurred while finishing search [Code 478]');
        });
    },
    showTaskModal() {
      this.$refs['current-task'].show();

      let message = {
        type: 'ShowTaskModal',
        source: 'Search',
        username: this.currentUser.username,
      };

      this.sender.sendGenericAction(message)
        .then(res => console.log(res.data))
        .catch(err => console.error(err));
    }
  }
}
</script>

<style scoped>
.navbar-text {
  color: white;
}

.navbar-button {
  padding: 0px 8px 0px 8px;
}
</style>
