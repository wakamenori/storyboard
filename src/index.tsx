import { render } from '@solidjs/web'
import { App } from './App.tsx'
import './styles/base.css'
import './styles/player.css'
import './styles/timeline.css'
import './styles/library.css'
import './styles/responsive.css'

render(() => <App />, document.getElementById('root')!)
