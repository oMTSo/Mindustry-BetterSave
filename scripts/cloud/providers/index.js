// Git provider 分发：按配置选择 GitHub 或 Gitee 后端。
const github = require('bettersave/cloud/providers/github');
const gitee = require('bettersave/cloud/providers/gitee');

exports.github = github;
exports.gitee = gitee;

exports.providerApi = (conf) => {
    if (conf && conf.provider === 'gitee') return gitee;
    return github;
};
