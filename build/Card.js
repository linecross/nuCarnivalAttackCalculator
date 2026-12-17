import { Rarity, PotentialType, GAME_CONFIG, RuleType, TargetType } from './Constants.js';
import { Rule } from './CardRule.js';
import { Util } from './util/Util.js';
export class Card {
    constructor(name, char, rarity) {
        this.phase = [];
        this.currentHp = 100; // percentage
        this.level = 60;
        this.star = 5;
        this.bond = 5;
        this.potential = 12;
        this.potentialBoxes = null;
        this.limitLevel = -1;
        this.star3Rule = [];
        this.star5Rule = [];
        this.pot6Rule = [];
        this.pot12Rule = [];
        this.attackRule = [];
        this.skillLv1Rule = [];
        this.skillLv2Rule = [];
        this.skillLv3Rule = [];
        this.skillRule = [];
        this.name = name;
        this.char = char;
        this.rarity = rarity;
    }
    hasPhase(phase) {
        const phaseArr = Array.isArray(phase) ? phase : [phase];
        return phaseArr.findIndex(p => this.phase.includes(p)) != -1;
    }
    setPhase(phase) {
        const phaseArr = Array.isArray(phase) ? phase : [phase];
        this.phase = [];
        phaseArr.forEach(p => this.phase.push(p));
    }
    addPhase(phase) {
        this.phase.push(phase);
    }
    removePhase(phase) {
        this.phase = this.phase.filter(e => e != phase);
    }
    initSkill() {
        if (this.star >= 4)
            this.skillRule = this.skillLv3Rule;
        else if (this.star >= 2)
            this.skillRule = this.skillLv2Rule;
        else
            this.skillRule = this.skillLv1Rule;
    }
    getPassiveRuleSummary() {
        let ruleArr = [];
        if (this.star >= 3)
            ruleArr = ruleArr.concat(this.star3Rule);
        if (this.star == 5)
            ruleArr = ruleArr.concat(this.star5Rule);
        const isHighRarity = this.rarity == Rarity.SSR || this.rarity == Rarity.SR;
        if (this.isPotentialPassiveUnlocked(isHighRarity ? 6 : 3))
            ruleArr = ruleArr.concat(this.pot6Rule);
        if (this.isPotentialPassiveUnlocked(isHighRarity ? 12 : 6))
            ruleArr = ruleArr.concat(this.pot12Rule);
        return ruleArr;
    }
    getAttackRuleSummary() {
        this.initSkill();
        let ruleArr = [];
        ruleArr = ruleArr.concat(this.attackRule);
        ruleArr = ruleArr.concat(this.skillRule);
        return ruleArr;
    }
    getCardVal(baseVal, potential) {
        let val = 0;
        val = Math.ceil(baseVal / Math.pow(Math.fround(1.05), 59)) * (0.5 + (0.1 * this.star));
        let bondVal = 0;
        if (this.bond > 0 && this.rarity != Rarity.N) {
            let bondVals = GAME_CONFIG.ROOM.DEFAULT;
            if (this.rarity == Rarity.SSR) {
                bondVals = GAME_CONFIG.ROOM.SSR;
            }
            bondVal = bondVals.slice(0, this.bond).reduce((sum, e) => sum + e, 0);
        }
        val = Math.floor(val * Math.pow(Math.fround(1.05), this.getLevel() - 1) * Math.fround(1 + bondVal / 100) * Math.fround(1 + potential / 100));
        return val;
    }
    getLevel() {
        if (this.limitLevel != -1 && this.level > this.limitLevel) {
            return this.limitLevel;
        }
        return this.level;
    }
    getAtk() {
        if (this.atk != null) {
            return Math.floor(this.atk);
        }
        if (this.baseAtk == null) {
            return 0;
        }
        return this.getCardVal(this.baseAtk, this.getAtkPotential());
    }
    getHp() {
        if (this.hp != null) {
            return Math.floor(this.hp);
        }
        if (this.baseHp == null) {
            return 0;
        }
        return this.getCardVal(this.baseHp, this.getHpPotential());
    }
    getSelfHpUp() {
        const passiveRuleArr = this.getPassiveRuleSummary();
        const selfHpUp = passiveRuleArr.filter((r) => r.type == RuleType.hpUp)
            .filter((r) => r.target == null || r.target.type.includes(TargetType.self))
            .map((r) => Util.getPercentNumber(r.value))
            .reduce((sum, e) => sum + e, 0);
        return selfHpUp;
    }
    getActualHp(extraHpUp) {
        return Math.floor(this.getHp() * (1 + (this.getSelfHpUp() + Number(extraHpUp)) / 100));
    }
    getBp() {
        return Math.floor(this.getHp() + (this.getAtk() * 5));
    }
    getHpPotential() {
        return this.potentialBoxes == null
            ? this.getPotentialPercent('hp', this.potential)
            : this.sumPotentialPercent('hp', this.potential, this.potentialBoxes);
    }
    getAtkPotential() {
        return this.potentialBoxes == null
            ? this.getPotentialPercent('atk', this.potential)
            : this.sumPotentialPercent('atk', this.potential, this.potentialBoxes);
    }
    getPotentialPercent(hpOrAtk, tier) {
        return this.sumPotentialPercent(hpOrAtk, tier, null);
    }
    getPotentialBoxes() {
        const table = this.getPotentialTable();
        const tier = this.getEffectivePotentialTier(this.potential, table.hp.length);
        const row = Math.max(0, tier - 1);
        return table.hp[row].map((hp, i) => ({
            type: hp > 0 ? 'hp' : table.atk[row][i] > 0 ? 'atk' : 'passive',
            checked: tier > 0 && (this.potentialBoxes == null || this.potentialBoxes[i] === true)
        }));
    }
    isPotentialPassiveUnlocked(tier) {
        var _a, _b;
        const isHighRarity = this.rarity == Rarity.SSR || this.rarity == Rarity.SR;
        if (tier !== 6 && tier !== (isHighRarity ? 12 : 3))
            return false;
        if (!(this.potential >= tier))
            return false;
        if (this.potentialBoxes == null)
            return true;
        // Only the passive on the visible tier can be unchecked.
        const table = this.getPotentialTable();
        if (tier !== this.getEffectivePotentialTier(this.potential, table.hp.length))
            return true;
        return (_b = (_a = this.getPotentialBoxes().find(box => box.type === 'passive')) === null || _a === void 0 ? void 0 : _a.checked) !== null && _b !== void 0 ? _b : true;
    }
    getPotentialTable() {
        if (this.potType == PotentialType.A)
            return GAME_CONFIG.POTTYPE.A;
        if (this.potType == PotentialType.B)
            return GAME_CONFIG.POTTYPE.B;
        if (this.potType == PotentialType.C)
            return GAME_CONFIG.POTTYPE.C;
        return GAME_CONFIG.POTTYPE.D;
    }
    getEffectivePotentialTier(tier, tableLength) {
        const maxTier = this.rarity == Rarity.R || this.rarity == Rarity.N ? 6 : tableLength;
        return tier > 0 ? Math.min(Math.ceil(tier), maxTier, tableLength) : 0;
    }
    sumPotentialPercent(hpOrAtk, tier, boxes) {
        if (hpOrAtk !== 'hp' && hpOrAtk !== 'atk')
            throw new RangeError('Unknown potential stat: ' + hpOrAtk);
        const potArr = this.getPotentialTable()[hpOrAtk];
        const effectiveTier = this.getEffectivePotentialTier(tier, potArr.length);
        let sum = 0;
        for (let i = 0; i < effectiveTier; i++) {
            sum += boxes != null && i === effectiveTier - 1
                ? potArr[i].reduce((total, value, j) => boxes[j] === true ? total + value : total, 0)
                : potArr[i].reduce((a, b) => a + b);
        }
        return sum;
    }
    static loadCard(data) {
        const card = new Card();
        for (const key of Object.keys(data)) {
            card[key] = data[key];
        }
        return card;
    }
    static loadCardFromJson(name, data, isLoadFulldata = true) {
        let card = new Card();
        card.name = name;
        card = Card.updateCard(card, data, isLoadFulldata);
        return card;
    }
    updateCard(data, isLoadFulldata = true) {
        return Card.updateCard(this, data, isLoadFulldata);
    }
    static updateCard(card, data, isLoadFulldata = true) {
        const simpleRules = isLoadFulldata ? ['attackRule', 'skillLv1Rule', 'skillLv2Rule', 'skillLv3Rule'] : [];
        const permRules = ['star3Rule', 'star5Rule', 'pot6Rule', 'pot12Rule'];
        for (const key of Object.keys(data)) {
            if (simpleRules.includes(key) || permRules.includes(key)) {
                const isPermRule = permRules.includes(key);
                card[key] = [];
                for (const ruleItem of data[key]) {
                    const rule = Rule.loadRule(ruleItem, isPermRule);
                    rule.parentCardName = card.name;
                    card[key].push(rule);
                }
            }
            else {
                card[key] = data[key];
            }
        }
        return card;
    }
}
export class Team {
    constructor() {
        this.cards = [];
        this.position = [];
        this.actionOrder = [];
        this.actionOrderByTurn = [];
    }
    reset() {
        this.cards = [];
        this.position = [];
        this.actionOrder = [];
    }
    addCard(card, pos = null) {
        if (card == null) {
            return;
        }
        this.cards.push(card);
        this.actionOrder[this.cards.length - 1] = card.name;
        if (pos != null) {
            this.position[pos] = card.name;
        }
        else {
            this.position[this.cards.length] = card.name;
        }
    }
    updateActionOrder(name) {
        this.actionOrder = name;
    }
    updateActionOrderByTurn(name) {
        this.actionOrderByTurn = name;
    }
    getCard(name) {
        const result = this.cards.filter(e => e.name == name);
        return result.length > 0 ? result[0] : null;
    }
    getCardByPos(posArr) {
        const cards = [];
        for (const pos of posArr) {
            if (this.position.length >= pos) {
                cards.push(this.getCard(this.position[pos]));
            }
        }
        return cards;
    }
    getCardByActionOrder(turn) {
        const cards = [];
        let turnOrder = this.actionOrderByTurn[turn] ? this.actionOrderByTurn[turn] : this.actionOrder;
        for (const name of turnOrder) {
            cards.push(this.getCard(name));
        }
        return cards;
    }
    getBattlePower() {
        return this.cards.reduce((sum, card) => sum + card.getBp(), 0);
    }
    getCharCount(char) {
        return this.cards.filter(e => e.char == char).length;
    }
    hasChar(char) {
        return this.getCharCount(char) > 0;
    }
    getClassCount(cardClass) {
        return this.cards.filter(e => e.class == cardClass).length;
    }
    hasClass(cardClass) {
        return this.getClassCount(cardClass) > 0;
    }
    getElementCount(element) {
        return this.cards.filter(e => e.element == element).length;
    }
    hasElement(element) {
        return this.getElementCount(element) > 0;
    }
}
export class CardCenter {
    static setMainCardData(obj) {
        CardCenter.cardData = obj;
    }
    static addUserCardData(newObj) {
        CardCenter.concatData(CardCenter.userCardData, newObj);
    }
    static setEnemyData(obj) {
        CardCenter.enemyCardData = obj;
    }
    static addUserEnemyData(newObj) {
        CardCenter.concatData(CardCenter.userEnemyCardData, newObj);
    }
    static getEnemyData() {
        if (Object.keys(CardCenter.userEnemyCardData).length === 0) {
            return CardCenter.enemyCardData;
        }
        let fullCardData = JSON.parse(JSON.stringify(CardCenter.enemyCardData));
        fullCardData = CardCenter.concatData(fullCardData, CardCenter.userEnemyCardData);
        return fullCardData;
    }
    static getEnemyList() {
        const activeEnemyNames = [];
        for (const [name, data] of Object.entries(CardCenter.getEnemyData())) {
            if (data['active'] === 'true') {
                activeEnemyNames.push(name);
            }
        }
        return activeEnemyNames;
    }
    static getEnemyCard(key) {
        const fullEnemyData = CardCenter.getEnemyData();
        if (fullEnemyData[key] != null) {
            return EnemyCard.loadCardFromJson(key, fullEnemyData[key]);
        }
        return null;
    }
    static concatData(o1, o2) {
        for (const key of Object.keys(o2)) {
            o1[key] = o2[key];
        }
        return o1;
    }
    static getCardData() {
        if (Object.keys(CardCenter.userCardData).length === 0) {
            return CardCenter.cardData;
        }
        let fullCardData = JSON.parse(JSON.stringify(CardCenter.cardData));
        fullCardData = CardCenter.concatData(fullCardData, CardCenter.userCardData);
        return fullCardData;
    }
    static setupDefaultTeamStar(team, ssrStar, srStar) {
        for (const card of team.cards) {
            if (card.rarity == Rarity.SSR) {
                card.star = ssrStar;
            }
            else if (card.rarity == Rarity.SR) {
                card.star = srStar;
            }
        }
    }
    static loadCard(name) {
        if (CardCenter.getCardData()[name] == null) {
            throw new Error('Card does not exists: ' + name);
        }
        return Card.loadCardFromJson(name, CardCenter.getCardData()[name]);
    }
    // only get basic card info
    static loadCardBasic(name) {
        if (CardCenter.getCardData()[name] == null) {
            throw new Error('Card does not exists: ' + name);
        }
        return Card.loadCardFromJson(name, CardCenter.getCardData()[name], false);
    }
    static getCardNameByChar(char) {
        let arr = [];
        const cardData = CardCenter.getCardData();
        for (const name of Object.keys(cardData)) {
            if (cardData[name].char == char) {
                arr.push(name);
            }
        }
        arr = arr.reverse();
        return arr;
    }
}
CardCenter.cardData = {};
CardCenter.userCardData = {};
CardCenter.enemyCardData = {};
CardCenter.userEnemyCardData = {};
export class EnemyCard extends Card {
    constructor() {
        super(...arguments);
        this.active = false;
        this.hpLock = [];
        this.battleHpLock = [];
        this.shield = 0;
    }
    static loadCardFromJson(name, data) {
        let card = new EnemyCard();
        card.name = name;
        card = EnemyCard.updateCard(card, data);
        return card;
    }
    updateCard(data) {
        return EnemyCard.updateCard(this, data);
    }
    static updateCard(card, data) {
        const simpleRules = ['attackRule', 'skillLv1Rule', 'skillLv2Rule', 'skillLv3Rule'];
        const permRules = ['star3Rule', 'star5Rule', 'pot6Rule', 'pot12Rule'];
        for (const key of Object.keys(data)) {
            if (simpleRules.includes(key) || permRules.includes(key)) {
                const isPermRule = permRules.includes(key);
                card[key] = [];
                for (const ruleItem of data[key]) {
                    const rule = Rule.loadRule(ruleItem, isPermRule);
                    rule.parentCardName = card.name;
                    card[key].push(rule);
                }
            }
            else {
                card[key] = data[key];
            }
        }
        return card;
    }
    addRemainHp(val) {
        if (this.remainHp + val >= this.hp) {
            this.remainHp = this.hp;
            this.currentHp = 1;
        }
        else {
            this.remainHp += val;
            this.currentHp = this.remainHp / this.hp;
        }
    }
    minusRemainHp(val) {
        let nextLockHpVal = 0;
        let nextLockHpPercent = 0;
        if (this.battleHpLock.length > 0) {
            nextLockHpPercent = Util.getNumber(this.battleHpLock[0]);
            nextLockHpVal = Math.floor(this.hp * nextLockHpPercent);
        }
        if (this.remainHp - val <= nextLockHpVal) {
            this.remainHp = nextLockHpVal;
            this.currentHp = nextLockHpPercent;
        }
        else {
            this.remainHp -= val;
            this.currentHp = this.remainHp / this.hp;
        }
        this.lowestHp = this.remainHp;
    }
}
//# sourceMappingURL=Card.js.map