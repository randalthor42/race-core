// Drivers, teams, car classes and tracks: load → domain function → save.

import { addDriver, updateDriver, listDrivers } from '../entities/drivers.js';
import { addTeam, updateTeam, listTeams } from '../entities/teams.js';
import { addCarClass, listCarClasses } from '../entities/cars.js';
import { addTrack, updateTrack, listTracks } from '../entities/tracks.js';
import { getById } from '../entities/collection.js';

export function createEntityService({ store }) {
  return {
    async addDriver(input) {
      return store.update((doc) => {
        const { drivers, driver } = addDriver(doc.drivers, input);
        doc.drivers = drivers;
        return driver;
      });
    },
    async updateDriver(id, patch) {
      return store.update((doc) => {
        const { drivers, driver } = updateDriver(doc.drivers, id, patch);
        doc.drivers = drivers;
        return driver;
      });
    },
    listDrivers(filter = {}) {
      return listDrivers(store.read().drivers, filter);
    },
    getDriver(id) {
      return getById(store.read().drivers, id, 'Driver');
    },

    async addTeam(input) {
      return store.update((doc) => {
        const { teams, team } = addTeam(doc.teams, input);
        doc.teams = teams;
        return team;
      });
    },
    async updateTeam(id, patch) {
      return store.update((doc) => {
        const { teams, team } = updateTeam(doc.teams, id, patch);
        doc.teams = teams;
        return team;
      });
    },
    listTeams() {
      return listTeams(store.read().teams);
    },
    getTeam(id) {
      return getById(store.read().teams, id, 'Team');
    },

    async addCarClass(input) {
      return store.update((doc) => {
        const { classes, carClass } = addCarClass(doc.classes, input);
        doc.classes = classes;
        return carClass;
      });
    },
    listCarClasses() {
      return listCarClasses(store.read().classes);
    },

    async addTrack(input) {
      return store.update((doc) => {
        const { tracks, track } = addTrack(doc.tracks, input);
        doc.tracks = tracks;
        return track;
      });
    },
    async updateTrack(id, patch) {
      return store.update((doc) => {
        const { tracks, track } = updateTrack(doc.tracks, id, patch);
        doc.tracks = tracks;
        return track;
      });
    },
    listTracks() {
      return listTracks(store.read().tracks);
    },
    getTrack(id) {
      return getById(store.read().tracks, id, 'Track');
    },
  };
}
