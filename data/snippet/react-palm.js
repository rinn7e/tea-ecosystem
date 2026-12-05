import { createStore, applyMiddleware } from 'redux'
import { taskMiddleware, withTask } from 'react-palm'
import Task from 'react-palm/tasks'
import { handleActions, createAction } from 'react-palm/actions'

export const DELAY = Task.fromPromise((time) =>
  new Promise(resolve => window.setTimeout(resolve, time)),

  'DELAY'
);

export const incrementWithDelay = createAction('DELAY_INCREMENT')
const increment = createAction('INCREMENT')

const reducer = handleActions({
  DELAY_INCREMENT: state =>
    withTask(state, DELAY(1000).map(increment)),

  INCREMENT: state => state + 1
}, 0)

const store = createStore(reducer, applyMiddleware(taskMiddleware))
