const { spawn } = require('child_process')
const fs = require('fs')
const net = require('net')
const path = require('path')
const {
    createBenchmarkFixture,
    printEnvironment,
    printStatistics,
    startApiServer
} = require('./benchmark-fixture.cjs')

const repositoryRoot = path.join(__dirname, '..')
const electronExecutable = require('electron')

class DevToolsClient {
    constructor(webSocketUrl) {
        this.socket = new WebSocket(webSocketUrl)
        this.nextId = 0
        this.pending = new Map()
        this.opened = new Promise((resolve, reject) => {
            this.socket.addEventListener('open', resolve, { once: true })
            this.socket.addEventListener('error', reject, { once: true })
        })

        this.socket.addEventListener('message', event => {
            const message = JSON.parse(event.data)
            if (!message.id) {
                return
            }

            const pending = this.pending.get(message.id)
            if (!pending) {
                return
            }

            this.pending.delete(message.id)
            if (message.error) {
                pending.reject(new Error(message.error.message))
            } else {
                pending.resolve(message.result)
            }
        })

        this.socket.addEventListener('close', () => {
            for (const pending of this.pending.values()) {
                pending.reject(new Error('Electron DevTools connection closed'))
            }
            this.pending.clear()
        })
    }

    async send(method, params = {}) {
        await this.opened
        const id = ++this.nextId
        const response = new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject })
        })
        this.socket.send(JSON.stringify({ id, method, params }))
        return response
    }

    async evaluate(expression) {
        const result = await this.send('Runtime.evaluate', {
            expression,
            awaitPromise: true,
            returnByValue: true
        })

        if (result.exceptionDetails) {
            throw new Error(
                result.exceptionDetails.exception?.description ||
                result.exceptionDetails.text
            )
        }

        return result.result.value
    }

    close() {
        this.socket.close()
    }
}

function getFreePort() {
    const server = net.createServer()
    return new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address()
            server.close(error => error ? reject(error) : resolve(port))
        })
    })
}

async function waitForPage(debugPort, child, getLogs) {
    const deadline = Date.now() + 30000
    let lastError

    while (Date.now() < deadline) {
        if (child.exitCode !== null) {
            throw new Error(
                `Electron exited with code ${child.exitCode}.\n${getLogs()}`
            )
        }

        try {
            const response = await fetch(
                `http://127.0.0.1:${debugPort}/json/list`
            )
            const targets = await response.json()
            const page = targets.find(target =>
                target.type === 'page' && target.url.includes('/dist/index.html')
            )
            if (page) {
                return page
            }
        } catch (error) {
            lastError = error
        }

        await new Promise(resolve => setTimeout(resolve, 100))
    }

    throw new Error(
        `Timed out waiting for the Electron renderer: ${lastError || getLogs()}`
    )
}

async function waitForValue(devtools, expression, timeoutMs = 30000) {
    const deadline = Date.now() + timeoutMs

    while (Date.now() < deadline) {
        const value = await devtools.evaluate(expression)
        if (value) {
            return value
        }
        await new Promise(resolve => setTimeout(resolve, 25))
    }

    throw new Error(`Timed out waiting for renderer condition: ${expression}`)
}

async function setLoginFields(devtools, user) {
    const username = JSON.stringify(user.username)
    const password = JSON.stringify(user.password)
    await devtools.evaluate(`(() => {
        const setValue = (selector, value) => {
            const input = document.querySelector(selector)
            const setter = Object.getOwnPropertyDescriptor(
                HTMLInputElement.prototype, 'value'
            ).set
            setter.call(input, value)
            input.dispatchEvent(new Event('input', { bubbles: true }))
            input.dispatchEvent(new Event('change', { bubbles: true }))
        }
        setValue('#username', ${username})
        setValue('#password', ${password})
        document.querySelector('form').requestSubmit()
    })()`)
}

function validateLoadResult(result, user) {
    if (
        result.receivedCount !== user.count ||
        result.renderedRows !== user.count ||
        result.filter !== 'All Games' ||
        result.search !== ''
    ) {
        throw new Error(
            `UI did not render the expected ${user.count}-game All Games library: ` +
            JSON.stringify(result)
        )
    }

    const duration = result.finishedAt - result.startedAt
    if (!Number.isFinite(duration) || duration <= 0) {
        throw new Error(`Invalid UI measurement duration: ${duration}`)
    }
    return duration
}

async function runBenchmark() {
    let fixture
    let api
    let electronProcess
    let devtools
    let childLogs = ''

    try {
        fixture = createBenchmarkFixture()
        api = await startApiServer(fixture.db)
        const debugPort = await getFreePort()
        const userDataDirectory = path.join(fixture.directory, 'electron-user-data')
        fs.mkdirSync(userDataDirectory, { recursive: true })

        const environment = {
            ...process.env,
            PLAYPORT_API_URL: api.baseUrl,
            PLAYPORT_BENCHMARK: 'true',
            PLAYPORT_BENCHMARK_USER_DATA_DIR: userDataDirectory
        }
        electronProcess = spawn(
            electronExecutable,
            [
                `--remote-debugging-port=${debugPort}`,
                '--remote-allow-origins=*',
                path.join(repositoryRoot, 'electron', 'main.cjs')
            ],
            {
                cwd: repositoryRoot,
                env: environment,
                stdio: ['ignore', 'pipe', 'pipe']
            }
        )

        const appendLog = chunk => {
            childLogs = (childLogs + chunk.toString()).slice(-4000)
        }
        electronProcess.stdout.on('data', appendLog)
        electronProcess.stderr.on('data', appendLog)

        const target = await waitForPage(
            debugPort,
            electronProcess,
            () => childLogs
        )
        devtools = new DevToolsClient(target.webSocketDebuggerUrl)
        await devtools.opened
        await devtools.send('Runtime.enable')
        await devtools.send('Page.enable')
        await waitForValue(
            devtools,
            'document.readyState === "complete" && Boolean(document.querySelector("#username"))'
        )
        await devtools.evaluate(`(() => {
            window.__playportBenchmarkResults = []
            window.addEventListener('playport:library-load-complete', event => {
                window.__playportBenchmarkResults.push(event.detail)
            })
        })()`)

        printEnvironment('Electron/React benchmark')
        console.log(
            'Boundary: Library loadGames request start through React GameList DOM ' +
            'commit, exact row verification, and two animation frames. Login, ' +
            'game scanning, app startup, and fixture setup are excluded.'
        )
        console.log('Warm-up: 5 per size; measured UI loads: 10 per size.')

        let loggedIn = false
        let resultCount = 0

        async function loadLibrary(user) {
            if (loggedIn) {
                await devtools.evaluate(`(() => {
                    [...document.querySelectorAll('button')]
                        .find(button => button.textContent.trim() === 'Logout')
                        .click()
                })()`)
                await waitForValue(
                    devtools,
                    'Boolean(document.querySelector("#username"))'
                )
                loggedIn = false
            }

            const previousCount = resultCount
            await setLoginFields(devtools, user)
            loggedIn = true
            const result = await waitForValue(
                devtools,
                `window.__playportBenchmarkResults.length > ${previousCount} ` +
                '? window.__playportBenchmarkResults[' +
                'window.__playportBenchmarkResults.length - 1] : null'
            )
            resultCount += 1
            return validateLoadResult(result, user)
        }

        const firstUser = fixture.users[0]
        const firstLoadMs = await loadLibrary(firstUser)
        console.log(
            `First library load (${firstUser.count} games, after login): ` +
            `${firstLoadMs.toFixed(2)} ms`
        )

        for (const user of fixture.users) {
            for (let warmup = 0; warmup < 5; warmup += 1) {
                await loadLibrary(user)
            }

            const samples = []
            for (let sample = 0; sample < 10; sample += 1) {
                samples.push(await loadLibrary(user))
            }

            const results = printStatistics(
                `${user.count} games (${samples.length} measured UI loads)`,
                samples
            )
            const withinTarget = results.max < 1000
            console.log(
                `${user.count}-game target (< 1000 ms): ` +
                (withinTarget ? 'PASS' : 'FAIL')
            )
            if (user.count === 500 && !withinTarget) {
                process.exitCode = 1
            }
        }
    } finally {
        try {
            if (devtools) {
                try {
                    await devtools.evaluate('window.close()')
                } catch (error) {
                    if (!/connection closed|websocket is not open/i.test(error.message)) {
                        console.warn(
                            'Could not close the benchmark Electron window cleanly:',
                            error.message
                        )
                    }
                }
                devtools.close()
            }
            if (electronProcess && electronProcess.exitCode === null) {
                await Promise.race([
                    new Promise(resolve => electronProcess.once('exit', resolve)),
                    new Promise(resolve => setTimeout(resolve, 5000))
                ])
                if (electronProcess.exitCode === null) {
                    electronProcess.kill()
                }
            }
        } finally {
            try {
                if (api) {
                    await api.close()
                }
            } finally {
                if (fixture) {
                    fixture.cleanup()
                }
            }
        }
    }
}

runBenchmark().catch(error => {
    console.error('UI benchmark failed:', error)
    process.exitCode = 1
})
